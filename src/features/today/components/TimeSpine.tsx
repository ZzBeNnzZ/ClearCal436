import { useState, type DragEvent } from 'react'
import { buildDayAgenda, type AgendaItem } from '../../../core/agenda/agenda'
import type { AppSnapshot, LocalDate } from '../../../core/model/types'
import { canDrag, dropSlots, planMove } from '../../../core/services/dragMove'
import { formatDayHeading, formatTime, formatTimeRange } from '../../../core/time/format'
import { useAnnounce } from '../../../shared/ui/useAnnounce'
import { EventCard, useCardProps } from '../../event-card'
import { useUndoableCommand } from '../../tasks'
import { placeNow } from './nowMarker'

type Row = { kind: 'item'; at: number; item: AgendaItem } | { kind: 'gap'; at: number; start: string; end: string } | { kind: 'now'; at: number }
const ORDER: Record<Row['kind'], number> = { now: 0, item: 1, gap: 2 }

function NowLine({ now, zone, extra }: { now: Date; zone: string; extra?: string }) {
  return (
    <span className="relative flex items-center gap-2 text-sm font-semibold text-accent">
      <span aria-hidden="true" className="absolute top-1/2 -left-[23px] size-3 -translate-y-1/2 rounded-full bg-accent" />
      Now · {formatTime(now.toISOString(), zone)}
      {extra && <span className="font-normal text-ink-muted">{extra}</span>}
    </span>
  )
}

/**
 * The Today signature element (SPEC §5.1): a single ordered list mixing timed items, quiet free-time rows and a
 * "now" marker. Gap rows are plain text, so meaning never depends on color. The marker sits inside the item or free
 * time that is happening now (`placeNow`).
 *
 * Timed items from local calendars can be dragged onto drop targets shown in the free-time rows. A drop runs the same
 * move commands as the editors (one occurrence of a recurring event, or one task block), so it has Undo; refused drops
 * say why. Dragging is optional: every move is also possible with the keyboard through the event editor or block dialog.
 */
export function TimeSpine({
  snapshot,
  date,
  now,
  isToday,
  onOpen,
}: {
  snapshot: AppSnapshot
  date: LocalDate
  now: Date
  isToday: boolean
  onOpen: (item: AgendaItem, opener: HTMLElement) => void
}) {
  const zone = snapshot.preferences.timeZone
  const day = buildDayAgenda(snapshot, date)
  const card = useCardProps(onOpen)
  const announce = useAnnounce()
  const runUndoable = useUndoableCommand()
  const [dragging, setDragging] = useState<AgendaItem | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)

  const gaps = snapshot.preferences.focusMode ? [] : day.freeGaps
  const placement = isToday ? placeNow(now.getTime(), day.timed, gaps) : null
  const rows: Row[] = [
    ...day.timed.map((item): Row => ({ kind: 'item', at: Date.parse(item.start), item })),
    // Focus Mode hides free-time rows to reduce clutter (FR-021); free time itself is unchanged.
    ...gaps.map((g): Row => ({ kind: 'gap', at: Date.parse(g.start), start: g.start, end: g.end })),
    ...(placement?.kind === 'row' ? [{ kind: 'now' as const, at: now.getTime() }] : []),
  ].sort((a, b) => a.at - b.at || ORDER[a.kind] - ORDER[b.kind])

  const targets = dragging ? new Map(dropSlots(snapshot, date, dragging, now).map((g) => [g.gapStart, g.slots])) : null

  function startDrag(e: DragEvent, item: AgendaItem) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', item.id)
    setDragging(item)
    setRefusal(null)
    announce(`Moving ${item.title}. Free times show where it can go.`)
  }
  function endDrag() {
    setDragging(null)
    setHovered(null)
  }
  function refuse(reason: string) {
    const text = `Can't move here: ${reason}.`
    setRefusal(text)
    announce(text, 'assertive')
  }
  async function dropAt(start: string) {
    const item = dragging
    endDrag()
    if (!item) return
    const planned = planMove(snapshot, item, start, now)
    if (!planned.ok) {
      refuse(planned.error)
      return
    }
    await runUndoable(planned.value.command, `Moved ${item.title} to ${formatTimeRange(planned.value.start, planned.value.end, zone)}`)
  }
  /** A drop anywhere that is not a target is refused with a reason, never ignored. */
  function dropElsewhere(e: DragEvent) {
    if (!dragging) return
    e.preventDefault()
    endDrag()
    refuse('drop it on one of the highlighted free times')
  }

  return (
    <>
      {refusal && (
        <p role="alert" className="mb-3 rounded-lg border-2 border-danger bg-card p-3 font-medium text-danger">
          {refusal}
        </p>
      )}
      {dragging && (
        <p className="mb-3 text-sm text-ink-muted">
          Moving {dragging.title} ({formatTimeRange(dragging.start, dragging.end, zone)}). Drop it on a highlighted free time; its length stays the same.
        </p>
      )}
      {/* Drag and drop is a pointer enhancement; keyboard users move items with the editor or block dialog (A11Y-010). */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <ol
        aria-label={`Schedule for ${formatDayHeading(date)}`}
        className="relative flex flex-col gap-2 border-l-2 border-line pl-4 sm:ml-20"
        onDragOver={(e) => { if (dragging) e.preventDefault() }}
        onDrop={dropElsewhere}
      >
        {rows.map((row) => {
          if (row.kind === 'now') {
            return (
              <li key="now" className="relative -ml-4 pl-4">
                <NowLine now={now} zone={zone} />
              </li>
            )
          }
          if (row.kind === 'gap') {
            const slots = targets?.get(row.start)
            const nowHere = placement?.kind === 'gap' && placement.start === row.start
            return (
              <li key={`gap-${row.start}`} className="py-1 text-sm text-ink-muted">
                <span className="italic">Free · {formatTimeRange(row.start, row.end, zone)}</span>
                {nowHere && <NowLine now={now} zone={zone} />}
                {targets && (
                  <ul aria-label={`Drop targets between ${formatTimeRange(row.start, row.end, zone)}`} className="mt-1 flex flex-wrap gap-2 not-italic">
                    {slots && slots.length > 0 ? (
                      slots.map((slot) => (
                        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drop target only; see above
                        <li
                          key={slot.start}
                          data-drop-target={slot.start}
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; setHovered(slot.start) }}
                          onDragLeave={() => { setHovered((h) => (h === slot.start ? null : h)) }}
                          onDrop={(e) => { e.preventDefault(); e.stopPropagation(); void dropAt(slot.start) }}
                          className={`rounded-lg border-2 border-dashed px-2 py-1 font-medium ${hovered === slot.start ? 'border-solid border-accent bg-accent text-on-accent' : 'border-accent bg-accent-soft text-accent'}`}
                        >
                          {hovered === slot.start ? 'Drop: ' : ''}
                          {formatTimeRange(slot.start, slot.end, zone)}
                        </li>
                      ))
                    ) : (
                      <li className="italic">No time here fits this item</li>
                    )}
                  </ul>
                )}
              </li>
            )
          }
          const draggable = canDrag(row.item)
          const nowHere = placement?.kind === 'item' && placement.id === row.item.id ? placement : null
          return (
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drag source only; see above
            <li
              key={row.item.id}
              className={`relative rounded-xl ${dragging?.id === row.item.id ? 'outline-2 outline-offset-2 outline-dashed outline-accent' : ''}`}
              draggable={draggable}
              onDragStart={draggable ? (e) => { startDrag(e, row.item) } : undefined}
              onDragEnd={endDrag}
            >
              <time aria-hidden="true" dateTime={row.item.start} className="absolute top-2 -left-24 hidden w-16 text-right text-sm text-ink-muted tabular-nums sm:block">
                {formatTime(row.item.start, zone)}
              </time>
              {nowHere && (
                <div className="mb-1">
                  <NowLine
                    now={now}
                    zone={zone}
                    extra={`· in progress${nowHere.alsoInProgress > 0 ? ` (and ${String(nowHere.alsoInProgress)} more at the same time)` : ''}`}
                  />
                </div>
              )}
              <EventCard {...card(row.item)} />
            </li>
          )
        })}
      </ol>
    </>
  )
}
