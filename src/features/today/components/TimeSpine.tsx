import { buildDayAgenda, type AgendaItem } from '../../../core/agenda/agenda'
import type { AppSnapshot, LocalDate } from '../../../core/model/types'
import { formatDayHeading, formatTime, formatTimeRange } from '../../../core/time/format'
import { DRAGGING_CLASS, DragStatus, DropTargets, useDragMove } from '../../drag-move'
import { EventCard, useCardProps } from '../../event-card'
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
 * time that is happening now (`placeNow`). Timed local items can be dragged onto drop targets in the free-time rows
 * (`useDragMove`, shared with Week and Agenda); the editors remain the keyboard alternative.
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
  const drag = useDragMove(snapshot, now)
  const gaps = snapshot.preferences.focusMode ? [] : day.freeGaps
  const placement = isToday ? placeNow(now.getTime(), day.timed, gaps) : null
  const rows: Row[] = [
    ...day.timed.map((item): Row => ({ kind: 'item', at: Date.parse(item.start), item })),
    // Focus Mode hides free-time rows to reduce clutter (FR-021); free time itself is unchanged.
    ...gaps.map((g): Row => ({ kind: 'gap', at: Date.parse(g.start), start: g.start, end: g.end })),
    ...(placement?.kind === 'row' ? [{ kind: 'now' as const, at: now.getTime() }] : []),
  ].sort((a, b) => a.at - b.at || ORDER[a.kind] - ORDER[b.kind])
  const targets = drag.dragging ? drag.slotsFor(date) : null

  return (
    <>
      <DragStatus drag={drag} />
      {/* Drag and drop is a pointer enhancement; keyboard users move items with the editor or block dialog (A11Y-010). */}
      { }
      <ol aria-label={`Schedule for ${formatDayHeading(date)}`} className="relative flex flex-col gap-2 border-l-2 border-line pl-4 sm:ml-20" {...drag.containerProps}>
        {rows.map((row) => {
          if (row.kind === 'now') {
            return (
              <li key="now" className="relative -ml-4 pl-4">
                <NowLine now={now} zone={zone} />
              </li>
            )
          }
          if (row.kind === 'gap') {
            const nowHere = placement?.kind === 'gap' && placement.start === row.start
            return (
              <li key={`gap-${row.start}`} className="py-1 text-sm text-ink-muted">
                <span className="italic">Free · {formatTimeRange(row.start, row.end, zone)}</span>
                {nowHere && <NowLine now={now} zone={zone} />}
                {targets && <DropTargets drag={drag} slots={targets.get(row.start)} label={`Drop targets between ${formatTimeRange(row.start, row.end, zone)}`} />}
              </li>
            )
          }
          const nowHere = placement?.kind === 'item' && placement.id === row.item.id ? placement : null
          return (
             
            <li key={row.item.id} className={`relative ${DRAGGING_CLASS}`} {...drag.sourceProps(row.item)}>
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
