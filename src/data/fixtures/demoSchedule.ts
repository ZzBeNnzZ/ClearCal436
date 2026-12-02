import { createEmptySnapshot } from '../../core/model/defaults'
import type { AppSnapshot, Calendar, FixedEvent, FlexibleTask, LocalDate, LocalTime } from '../../core/model/types'
import { addDaysToLocalDate, instantFromLocal, weekdayOf } from '../../core/time/dates'

// Fictional standardized study schedule (SPEC §10.1). Fixed ids and timestamps keep resets identical across trials.
const ZONE = 'America/Chicago'
/** The original sample week. Every date below is an offset in days from its Monday, so the whole fixture can move by whole weeks. */
const BASE_ANCHOR: LocalDate = '2026-11-30'

const DEMO_CALENDARS: Calendar[] = [
  { id: 'demo-cal-class', name: 'Class', categoryId: 'cat-class', source: 'local' },
  { id: 'demo-cal-homework', name: 'Homework', categoryId: 'cat-homework', source: 'local' },
  { id: 'demo-cal-meetings', name: 'Meetings', categoryId: 'cat-meetings', source: 'local' },
  { id: 'demo-cal-personal', name: 'Personal', categoryId: 'cat-personal', source: 'local' },
  { id: 'demo-cal-exercise', name: 'Exercise', categoryId: 'cat-exercise', source: 'local' },
  { id: 'demo-cal-work', name: 'Work', categoryId: 'cat-work', source: 'local' },
]

function weekly(
  stamp: string,
  id: string,
  title: string,
  calendar: Calendar,
  firstDate: LocalDate,
  start: LocalTime,
  end: LocalTime,
  weekdays: number[],
): FixedEvent {
  return {
    id,
    type: 'fixed',
    calendarId: calendar.id,
    categoryId: calendar.categoryId,
    title,
    priority: 'unlisted',
    tags: [],
    createdAt: stamp,
    updatedAt: stamp,
    busy: true,
    span: { allDay: false, start: instantFromLocal(firstDate, start, ZONE), end: instantFromLocal(firstDate, end, ZONE), timeZone: ZONE },
    // No end date: participants may run the study after the sample week and navigate back to it (ADR in docs/decisions.md).
    recurrence: { frequency: 'weekly', interval: 1, weekdays },
  }
}

function task(stamp: string, id: string, title: string, calendar: Calendar, durationMinutes: number, dueDate: LocalDate, dueTime: LocalTime): FlexibleTask {
  return {
    id,
    type: 'flexible',
    calendarId: calendar.id,
    categoryId: calendar.categoryId,
    title,
    // Priorities stay unlisted so the comparative study has no hidden variable (SPEC §10.1).
    priority: 'unlisted',
    tags: [],
    createdAt: stamp,
    updatedAt: stamp,
    durationMinutes,
    deadline: instantFromLocal(dueDate, dueTime, ZONE),
    earliestStart: stamp,
    allowSplit: false,
  }
}

/** The first Monday on or after `today` (ADR-071): the sample week always lies ahead, so no task is already overdue. */
export function demoAnchorFor(today: LocalDate): LocalDate {
  return addDaysToLocalDate(today, (8 - weekdayOf(today)) % 7)
}

/**
 * The study fixture. `anchorMonday` moves every date by whole weeks (default: the original sample week, which keeps
 * deterministic fixtures for tests). Times of day, weekdays, durations and the lack of priorities never change.
 */
export function buildDemoSnapshot(anchorMonday: LocalDate = BASE_ANCHOR): AppSnapshot {
  if (weekdayOf(anchorMonday) !== 1) throw new Error(`The sample week must start on a Monday, got ${anchorMonday}`)
  const day = (offset: number) => addDaysToLocalDate(anchorMonday, offset)
  const stamp = instantFromLocal(anchorMonday, '00:00', ZONE)
  const [classCal, homework, meetings, personal, exercise, work] = DEMO_CALENDARS as [Calendar, Calendar, Calendar, Calendar, Calendar, Calendar]
  const base = createEmptySnapshot(ZONE)
  return {
    ...base,
    calendars: DEMO_CALENDARS.map((c) => ({ ...c })),
    fixedEvents: [
      weekly(stamp, 'demo-evt-class12', 'Class 1, 2', classCal, day(0), '08:00', '11:00', [1, 3, 5]),
      weekly(stamp, 'demo-evt-class34', 'Class 3, 4', classCal, day(1), '10:30', '12:00', [2, 4]),
      weekly(stamp, 'demo-evt-club', 'Club Meeting', meetings, day(0), '18:00', '20:00', [1]),
      weekly(stamp, 'demo-evt-job', 'Job', work, day(0), '20:00', '21:30', [1, 2, 3, 4, 5]),
    ],
    flexibleTasks: [
      task(stamp, 'demo-task-study', 'Study for a test', homework, 180, day(4), '10:00'),
      task(stamp, 'demo-task-gym', 'Gym', exercise, 180, day(6), '20:00'),
      task(stamp, 'demo-task-grocery', 'Grocery Shopping', personal, 60, day(1), '17:00'),
      task(stamp, 'demo-task-assignment', 'Assignment', homework, 120, day(2), '23:59'),
    ],
    preferences: { ...base.preferences, visibleCalendarIds: DEMO_CALENDARS.map((c) => c.id) },
  }
}
