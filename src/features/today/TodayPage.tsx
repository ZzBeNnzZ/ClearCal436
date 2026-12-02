import { CalendarPlus, TriangleAlert } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { markSlide, slideBetween } from '../../shared/a11y/slide'
import { buildDayAgenda } from '../../core/agenda/agenda'
import type { Density, LocalDate } from '../../core/model/types'
import { resetFilters, setDensity } from '../../core/services/preferences'
import { isValidLocalDate } from '../../core/time/calendarGrid'
import { addDaysToLocalDate } from '../../core/time/dates'
import { formatDayHeading } from '../../core/time/format'
import { useAppSnapshot, useCommands, useNow, useToday } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { Button } from '../../shared/ui/Button'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SegmentedControl } from '../../shared/ui/SegmentedControl'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { DateNavigator, EventCard, useCardProps } from '../event-card'
import { useEventEditor } from '../event-editor'
import { usePreview } from '../event-preview'
import { FilterPanel, FilterSummary } from '../filters'
import { useBlockConflicts } from '../scheduling'
import { selectTaskRows } from '../tasks'
import { TimeSpine } from './components/TimeSpine'

export const DENSITY_HINT = 'Changes how much each card shows. Nothing is deleted.'

const DENSITY_OPTIONS = [
  { value: 'minimal', label: 'Minimal' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'detailed', label: 'Detailed' },
] as const satisfies readonly { value: Density; label: string }[]

/** Chronological agenda for one day (FR-002). The selected date lives in the address: /today?date=YYYY-MM-DD. */
export function TodayPage() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const today = useToday()
  const now = useNow()
  const preview = usePreview()
  const editor = useEventEditor()
  const [params, setParams] = useSearchParams()
  const conflicts = useBlockConflicts()
  const card = useCardProps(preview.open)

  const requested = params.get('date')
  const date: LocalDate = requested !== null && isValidLocalDate(requested) ? requested : today
  const isToday = date === today
  const day = buildDayAgenda(snapshot, date)
  const heading = formatDayHeading(date)

  function goTo(next: LocalDate) {
    markSlide(slideBetween(date, next))
    setParams(next === today ? {} : { date: next })
  }

  async function changeDensity(density: Density) {
    const result = await run(setDensity(density))
    const label = DENSITY_OPTIONS.find((o) => o.value === density)?.label ?? density
    if (result.ok) announce(`Information density set to ${label}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  async function resetAndAnnounce() {
    const result = await run(resetFilters())
    if (result.ok) announce('Filters reset. Showing everything.')
    else announce(describeFailure(result.error), 'assertive')
  }

  const needingTime = selectTaskRows(snapshot).filter((row) => row.filter === 'unscheduled').length
  const empty = day.timed.length === 0 && day.allDay.length === 0

  return (
    <>
      <PageHeading title={isToday ? 'Today' : heading} />
      <div className="mb-6 flex flex-col gap-4">
        <DateNavigator
          unit="day"
          label={heading}
          date={date}
          atToday={isToday}
          onPrevious={() => {
            goTo(addDaysToLocalDate(date, -1))
          }}
          onNext={() => {
            goTo(addDaysToLocalDate(date, 1))
          }}
          onToday={() => {
            goTo(today)
          }}
          onPick={goTo}
        />
        <SegmentedControl<Density> legend="Information density" hint={DENSITY_HINT} options={DENSITY_OPTIONS} value={snapshot.preferences.density} onChange={(d) => void changeDensity(d)} />
        <FilterPanel />
        <FilterSummary hiddenCount={day.hiddenCount} />
      </div>

      {conflicts.size > 0 && (
        <section aria-labelledby="conflicts-heading" className="mb-6 rounded-xl border-2 border-danger bg-card p-4">
          <h2 id="conflicts-heading" className="flex items-center gap-2 text-lg font-semibold">
            <TriangleAlert aria-hidden="true" size={20} className="shrink-0 text-danger" />
            Task blocks with conflicts: {conflicts.size}
          </h2>
          <p>
            {conflicts.size === 1 ? 'A scheduled task block overlaps' : `${String(conflicts.size)} scheduled task blocks overlap`} other commitments. Nothing was moved.
          </p>
          <Link to="/tasks?show=all" className="inline-flex min-h-11 items-center text-accent underline">Review conflicts</Link>
        </section>
      )}
      {day.allDay.length > 0 && (
        <section aria-labelledby="all-day-heading" className="mb-6">
          <h2 id="all-day-heading" className="mb-2 text-lg font-semibold">
            All day
          </h2>
          <ul className="flex flex-col gap-2">
            {day.allDay.map((item) => (
              <li key={item.id}>
                <EventCard {...card(item)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {empty && day.hiddenCount > 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-control p-6">
          <p>All {day.hiddenCount} {day.hiddenCount === 1 ? 'item' : 'items'} on this day are hidden by filters.</p>
          <Button onClick={() => void resetAndAnnounce()}>Reset filters</Button>
        </div>
      ) : empty ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-control p-6">
          <p>Nothing scheduled for {heading}.</p>
          <Button
            variant="primary"
            aria-label={`Add an event on ${heading}`}
            onClick={() => {
              editor.openCreate({ date })
            }}
          >
            <CalendarPlus aria-hidden="true" size={20} />
            Add an event
          </Button>
        </div>
      ) : (
        <section aria-labelledby="schedule-heading">
          <h2 id="schedule-heading" className="sr-only">
            Schedule
          </h2>
          <TimeSpine snapshot={snapshot} date={date} now={now} isToday={isToday} onOpen={preview.open} />
        </section>
      )}
      {needingTime > 0 && (
        <section aria-labelledby="needing-time-heading" className="mt-6 rounded-xl border border-line bg-card p-4">
          <h2 id="needing-time-heading" className="text-lg font-semibold">Flexible tasks needing a time: {needingTime}</h2>
          <Link to="/tasks?show=unscheduled" className="inline-flex min-h-11 items-center text-accent underline">Review tasks</Link>
        </section>
      )}
    </>
  )
}
