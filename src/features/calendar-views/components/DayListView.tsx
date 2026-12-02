import { itemsInRange, type AgendaItem } from '../../../core/agenda/agenda'
import { applyDisplayFilters } from '../../../core/agenda/displayFilters'
import type { AppSnapshot, LocalDate } from '../../../core/model/types'
import { addDaysToLocalDate } from '../../../core/time/dates'
import { formatDayHeading } from '../../../core/time/format'
import { EventCard, useCardProps } from '../../event-card'
import { FilterSummary } from '../../filters'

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
  const all = itemsInRange(snapshot, start, addDaysToLocalDate(start, days), { visibleOnly: false })
  const hidden = new Set<string>()
  const items = new Map([...all.entries()].map(([date, list]) => {
    const filtered = applyDisplayFilters(list, snapshot, { date })
    for (const item of list) if (!filtered.shown.includes(item)) hidden.add(item.id)
    return [date, filtered.shown] as const
  }))
  const card = useCardProps(onOpen)
  const shown = [...items.entries()].filter(([, list]) => showEmptyDays || list.length > 0)

  const summary = <FilterSummary hiddenCount={hidden.size} />
  if (shown.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {summary}
        <p className="text-ink-muted">
          {hidden.size > 0 ? `All ${String(hidden.size)} items in these ${String(days)} days are hidden by filters.` : `Nothing scheduled in these ${String(days)} days.`}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {summary}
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
