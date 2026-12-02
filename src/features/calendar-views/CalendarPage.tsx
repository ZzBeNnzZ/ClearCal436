import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { markSlide, slideBetween } from '../../shared/a11y/slide'
import type { LocalDate } from '../../core/model/types'
import { addMonths, firstOfMonth, isValidLocalDate, monthGrid, yearMonthOf } from '../../core/time/calendarGrid'
import { addDaysToLocalDate, startOfWeek } from '../../core/time/dates'
import { formatMonthDay, formatMonthYear } from '../../core/time/format'
import { useAppSnapshot, useToday } from '../../state/hooks'
import { SegmentedControl } from '../../shared/ui/SegmentedControl'
import { DateNavigator } from '../event-card'
import { usePreview } from '../event-preview'
import { ViewOptionsToggle } from '../view-options'
import { FilterPanel } from '../filters'
import { GenerateSchedulesHeader } from '../scheduling'
import { DayListView } from './components/DayListView'
import { MonthView } from './components/MonthView'

const VIEWS = ['month', 'week', 'agenda'] as const
type View = (typeof VIEWS)[number]
const VIEW_OPTIONS = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'agenda', label: 'Agenda' },
] as const satisfies readonly { value: View; label: string }[]

const AGENDA_DAYS = 14

function isView(value: string | undefined): value is View {
  return VIEWS.some((v) => v === value)
}

/** Month, week and agenda views over the shared selector (FR-003). View and date live in the address. */
export function CalendarPage() {
  const snapshot = useAppSnapshot()
  const today = useToday()
  const preview = usePreview()
  const navigate = useNavigate()
  const { view } = useParams()
  const [params] = useSearchParams()

  if (!isView(view)) return <Navigate to="/calendar/month" replace />

  const requested = params.get('date')
  const date: LocalDate = requested !== null && isValidLocalDate(requested) ? requested : today
  const weekStartsOn = snapshot.preferences.weekStartsOn
  const go = (nextView: View, nextDate: LocalDate) => {
    if (nextView === view && nextDate !== date) markSlide(slideBetween(date, nextDate))
    void navigate(`/calendar/${nextView}?date=${nextDate}`)
  }

  const { year, month } = yearMonthOf(date)
  const weekStart = startOfWeek(date, weekStartsOn)
  const rangeLabel = (start: LocalDate, days: number) => {
    const end = addDaysToLocalDate(start, days - 1)
    return `${formatMonthDay(start)} – ${formatMonthDay(end)}, ${end.slice(0, 4)}`
  }

  const nav =
    view === 'month'
      ? {
          unit: 'month' as const,
          label: formatMonthYear(year, month),
          atToday: today.startsWith(firstOfMonth(year, month).slice(0, 7)),
          step: (delta: number) => {
            const m = addMonths(year, month, delta)
            return firstOfMonth(m.year, m.month)
          },
        }
      : {
          unit: 'week' as const,
          label: view === 'week' ? rangeLabel(weekStart, 7) : rangeLabel(date, AGENDA_DAYS),
          atToday: view === 'week' ? startOfWeek(today, weekStartsOn) === weekStart : date === today,
          step: (delta: number) => addDaysToLocalDate(view === 'week' ? weekStart : date, delta * 7),
        }

  return (
    <>
      <GenerateSchedulesHeader title="Calendar" />
      <div className="mb-6 flex flex-col gap-4">
        <SegmentedControl<View>
          legend="View"
          options={VIEW_OPTIONS}
          value={view}
          onChange={(v) => {
            go(v, date)
          }}
        />
        <DateNavigator
          unit={nav.unit}
          label={nav.label}
          date={date}
          atToday={nav.atToday}
          onPrevious={() => {
            go(view, nav.step(-1))
          }}
          onNext={() => {
            go(view, nav.step(1))
          }}
          onToday={() => {
            go(view, today)
          }}
          onPick={(d) => {
            go(view, d)
          }}
          actions={<ViewOptionsToggle />}
        />
        <FilterPanel {...(view === 'month' && { weekKeys: monthGrid(year, month, weekStartsOn).flatMap((row) => (row[0] ? [row[0]] : [])) })} />
      </div>
      {view === 'month' && <MonthView snapshot={snapshot} year={year} month={month} today={today} onOpen={preview.open} />}
      {view === 'week' && <DayListView snapshot={snapshot} start={weekStart} days={7} showEmptyDays onOpen={preview.open} />}
      {view === 'agenda' && <DayListView snapshot={snapshot} start={date} days={AGENDA_DAYS} showEmptyDays={false} onOpen={preview.open} />}
    </>
  )
}
