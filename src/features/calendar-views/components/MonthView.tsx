import { Link, useNavigate } from 'react-router'
import { itemsInRange, type AgendaItem } from '../../../core/agenda/agenda'
import type { AppSnapshot, LocalDate } from '../../../core/model/types'
import { monthGrid } from '../../../core/time/calendarGrid'
import { addDaysToLocalDate, weekdayOf } from '../../../core/time/dates'
import { formatDayHeading, formatMonthYear, WEEKDAY_NAMES, WEEKDAY_SHORT } from '../../../core/time/format'
import { EventCard } from '../../event-card'
import { useBlockConflicts } from '../../scheduling'
import { cardPropsFor } from './useCardProps'

const MAX_CARDS = 3

/** Month grid as a native table (A11Y-008). Each day links to its full agenda; extra items collapse to "+N more". */
export function MonthView({
  snapshot,
  year,
  month,
  today,
  onOpen,
}: {
  snapshot: AppSnapshot
  year: number
  month: number
  today: LocalDate
  onOpen: (item: AgendaItem, opener: HTMLElement) => void
}) {
  const navigate = useNavigate()
  const rows = monthGrid(year, month, snapshot.preferences.weekStartsOn)
  const first = rows[0]?.[0] ?? today
  const lastRow = rows.at(-1) ?? []
  const items = itemsInRange(snapshot, first, addDaysToLocalDate(lastRow.at(-1) ?? first, 1), { visibleOnly: true })
  const monthPrefix = `${String(year)}-${String(month).padStart(2, '0')}`
  const conflicts = useBlockConflicts()
  const card = cardPropsFor(snapshot, onOpen, conflicts)
  const headers = (rows[0] ?? []).map((d) => weekdayOf(d))
  const openDay = (date: LocalDate) => void navigate(`/today?date=${date}`)

  return (
    <div className="flex flex-col gap-2">
      {/* Keyboard users scroll this region by moving through the day buttons inside it. */}
      {/* `relative` keeps absolutely positioned screen-reader text inside the scroll area (otherwise the page scrolls sideways). */}
      <div role="region" aria-label="Month grid, scroll sideways if needed" className="relative overflow-x-auto rounded-xl border border-line bg-card">
        <table className="w-full min-w-[44rem] table-fixed border-collapse">
          <caption className="sr-only">{formatMonthYear(year, month)}</caption>
          <thead>
            <tr>
              {headers.map((weekday) => (
                <th key={weekday} scope="col" className="border-b border-line px-2 py-2 text-left text-sm font-semibold text-ink-muted">
                  <span aria-hidden="true">{WEEKDAY_SHORT[weekday]}</span>
                  <span className="sr-only">{WEEKDAY_NAMES[weekday]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((week) => (
              <tr key={week[0]}>
                {week.map((date) => {
                  const dayItems = items.get(date) ?? []
                  const inMonth = date.startsWith(monthPrefix)
                  const isToday = date === today
                  const extra = dayItems.length - MAX_CARDS
                  const heading = formatDayHeading(date)
                  const count = `${String(dayItems.length)} ${dayItems.length === 1 ? 'event' : 'events'}`
                  return (
                    <td key={date} className={`h-32 border border-line p-1 align-top ${inMonth ? '' : 'bg-muted-surface'}`}>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-current={isToday ? 'date' : undefined}
                            aria-label={`${heading}${isToday ? ', today' : ''}, ${count}`}
                            onClick={() => {
                              openDay(date)
                            }}
                            className={`inline-flex min-h-7 min-w-7 items-center gap-1 self-start rounded-full px-2 text-sm font-semibold ${
                              isToday ? 'bg-accent text-on-accent' : inMonth ? 'text-ink hover:bg-muted-surface' : 'text-ink-muted hover:bg-card'
                            }`}
                          >
                            {Number(date.slice(8, 10))}
                          </button>
                          {/* Visual badge only: "today" is already in the button's name (WCAG 2.5.3 label in name). */}
                          {isToday && (
                            <span aria-hidden="true" className="text-xs font-semibold text-accent">
                              Today
                            </span>
                          )}
                        </div>
                        {dayItems.slice(0, MAX_CARDS).map((item) => (
                          <EventCard key={item.id} {...card(item)} compact />
                        ))}
                        {extra > 0 && (
                          <button
                            type="button"
                            aria-label={`+${String(extra)} more, all ${count} on ${heading}`}
                            onClick={() => {
                              openDay(date)
                            }}
                            className="min-h-6 self-start rounded px-1 text-sm font-medium text-accent underline underline-offset-2"
                          >
                            +{extra} more
                          </button>
                        )}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm md:hidden">
        <Link to={`/calendar/agenda?date=${first}`} className="font-medium text-accent underline underline-offset-2">
          Switch to agenda view
        </Link>{' '}
        for an easier list on small screens.
      </p>
    </div>
  )
}
