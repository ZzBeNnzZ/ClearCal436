import { itemsInRange, type AgendaItem } from '../../../core/agenda/agenda'
import type { AppSnapshot, LocalDate } from '../../../core/model/types'
import { addDaysToLocalDate } from '../../../core/time/dates'
import { formatDayHeading } from '../../../core/time/format'
import { EventCard } from '../../event-card'
import { useBlockConflicts } from '../../scheduling'
import { cardPropsFor } from './useCardProps'

/**
 * Week view (7 day sections, every day shown) and agenda view (days with items only). Simple lists instead of an
 * hour grid keep the structure clear for screen readers and narrow screens (A11Y-008).
 */
export function DayListView({
  snapshot,
  start,
  days,
  showEmptyDays,
  onOpen,
}: {
  snapshot: AppSnapshot
  start: LocalDate
  days: number
  showEmptyDays: boolean
  onOpen: (item: AgendaItem, opener: HTMLElement) => void
}) {
  const items = itemsInRange(snapshot, start, addDaysToLocalDate(start, days), { visibleOnly: true })
  const conflicts = useBlockConflicts()
  const card = cardPropsFor(snapshot, onOpen, conflicts)
  const shown = [...items.entries()].filter(([, list]) => showEmptyDays || list.length > 0)

  if (shown.length === 0) return <p className="text-ink-muted">Nothing scheduled in these {days} days.</p>

  return (
    <div className="flex flex-col gap-6">
      {shown.map(([date, list]) => {
        const id = `day-${date}`
        return (
          <section key={date} aria-labelledby={id}>
            <h2 id={id} className="mb-2 text-lg font-semibold">
              {formatDayHeading(date)}
            </h2>
            {list.length === 0 ? (
              <p className="text-sm text-ink-muted">Nothing scheduled</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {list.map((item) => (
                  <li key={item.id}>
                    <EventCard {...card(item)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
