import { buildDayAgenda, type AgendaItem } from '../../../core/agenda/agenda'
import type { AppSnapshot, Id, LocalDate } from '../../../core/model/types'
import { formatDayHeading, formatTime, formatTimeRange } from '../../../core/time/format'
import { EventCard } from '../../event-card'

type Row = { kind: 'item'; at: number; item: AgendaItem } | { kind: 'gap'; at: number; start: string; end: string } | { kind: 'now'; at: number }

const ORDER: Record<Row['kind'], number> = { now: 0, item: 1, gap: 2 }

/**
 * The Today signature element (SPEC §5.1): a single ordered list mixing timed items, quiet free-time rows and a
 * "now" marker. Gap rows are plain text, so meaning never depends on color.
 */
export function TimeSpine({
  snapshot,
  date,
  now,
  isToday,
  onOpen,
  conflicts,
}: {
  snapshot: AppSnapshot
  date: LocalDate
  now: Date
  isToday: boolean
  onOpen: (item: AgendaItem, opener: HTMLElement) => void
  conflicts?: ReadonlyMap<Id, readonly AgendaItem[]>
}) {
  const zone = snapshot.preferences.timeZone
  const day = buildDayAgenda(snapshot, date)
  const rows: Row[] = [
    ...day.timed.map((item): Row => ({ kind: 'item', at: Date.parse(item.start), item })),
    ...day.freeGaps.map((g): Row => ({ kind: 'gap', at: Date.parse(g.start), start: g.start, end: g.end })),
    ...(isToday ? [{ kind: 'now' as const, at: now.getTime() }] : []),
  ].sort((a, b) => a.at - b.at || ORDER[a.kind] - ORDER[b.kind])

  const calendarName = (id: string) => snapshot.calendars.find((c) => c.id === id)?.name ?? 'Unknown'
  const category = (id: string) => snapshot.categories.find((c) => c.id === id)

  return (
    <ol aria-label={`Schedule for ${formatDayHeading(date)}`} className="relative flex flex-col gap-2 border-l-2 border-line pl-4 sm:ml-20">
      {rows.map((row) => {
        if (row.kind === 'now') {
          return (
            <li key="now" className="relative -ml-4 flex items-center gap-2 pl-4 text-sm font-semibold text-accent">
              <span aria-hidden="true" className="absolute top-1/2 -left-[7px] size-3 -translate-y-1/2 rounded-full bg-accent" />
              Now · {formatTime(now.toISOString(), zone)}
            </li>
          )
        }
        if (row.kind === 'gap') {
          return (
            <li key={`gap-${row.start}`} className="py-1 text-sm text-ink-muted italic">
              Free · {formatTimeRange(row.start, row.end, zone)}
            </li>
          )
        }
        return (
          <li key={row.item.id} className="relative">
            <time aria-hidden="true" dateTime={row.item.start} className="absolute top-2 -left-24 hidden w-16 text-right text-sm text-ink-muted tabular-nums sm:block">
              {formatTime(row.item.start, zone)}
            </time>
            <EventCard
              item={row.item}
              category={category(row.item.categoryId)}
              calendarName={calendarName(row.item.calendarId)}
              density={snapshot.preferences.density}
              timeZone={zone}
              onOpen={onOpen}
              conflictWith={row.item.kind === 'block' ? conflicts?.get(row.item.blockId)?.map((c) => c.title) : undefined}
            />
          </li>
        )
      })}
    </ol>
  )
}
