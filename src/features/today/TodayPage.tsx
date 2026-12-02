import { CalendarPlus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { buildDayAgenda } from '../../core/agenda/agenda'
import type { LocalDate } from '../../core/model/types'
import { isValidLocalDate } from '../../core/time/calendarGrid'
import { addDaysToLocalDate } from '../../core/time/dates'
import { formatDayHeading } from '../../core/time/format'
import { useAppSnapshot, useNow, useToday } from '../../state/hooks'
import { Button } from '../../shared/ui/Button'
import { PageHeading } from '../../shared/ui/PageHeading'
import { DateNavigator, EventCard } from '../event-card'
import { useEventEditor } from '../event-editor'
import { usePreview } from '../event-preview'
import { selectTaskRows } from '../tasks'
import { ViewOptionsToggle } from '../view-options'
import { TimeSpine } from './components/TimeSpine'
import { effectiveCategories } from '../../core/appearance/palettes'

/** Chronological agenda for one day (FR-002). The selected date lives in the address: /today?date=YYYY-MM-DD. */
export function TodayPage() {
  const snapshot = useAppSnapshot()
  const today = useToday()
  const now = useNow()
  const preview = usePreview()
  const editor = useEventEditor()
  const [params, setParams] = useSearchParams()

  const requested = params.get('date')
  const date: LocalDate = requested !== null && isValidLocalDate(requested) ? requested : today
  const isToday = date === today
  const day = buildDayAgenda(snapshot, date)
  const heading = formatDayHeading(date)
  const zone = snapshot.preferences.timeZone

  function goTo(next: LocalDate) {
    setParams(next === today ? {} : { date: next })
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
          actions={<ViewOptionsToggle />}
        />
      </div>

      {day.allDay.length > 0 && (
        <section aria-labelledby="all-day-heading" className="mb-6">
          <h2 id="all-day-heading" className="mb-2 text-lg font-semibold">
            All day
          </h2>
          <ul className="flex flex-col gap-2">
            {day.allDay.map((item) => (
              <li key={item.id}>
                <EventCard
                  item={item}
                  category={effectiveCategories(snapshot).find((c) => c.id === item.categoryId)}
                  calendarName={snapshot.calendars.find((c) => c.id === item.calendarId)?.name ?? 'Unknown'}
                  density={snapshot.preferences.density}
                  timeZone={zone}
                  onOpen={preview.open}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {empty ? (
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
