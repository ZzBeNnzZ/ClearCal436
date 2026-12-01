import { createEmptySnapshot } from '../../core/model/defaults'
import type { AppSnapshot, Calendar, FixedEvent, FlexibleTask, LocalDate, LocalTime, Priority, Recurrence, RecurrenceException } from '../../core/model/types'
import { addDaysToLocalDate, instantFromLocal, startOfWeek } from '../../core/time/dates'

// Example data for exploring and testing every feature (SPEC §10.4). Never used in the study; the study uses demoSchedule.
// Deterministic for a given (today, timeZone) and anchored to the Monday of today's week so Today and Calendar have content.

const CALENDARS: Calendar[] = [
  { id: 'ex-cal-class', name: 'Class', categoryId: 'cat-class', source: 'local' },
  { id: 'ex-cal-homework', name: 'Homework', categoryId: 'cat-homework', source: 'local' },
  { id: 'ex-cal-meetings', name: 'Meetings', categoryId: 'cat-meetings', source: 'local' },
  { id: 'ex-cal-personal', name: 'Personal', categoryId: 'cat-personal', source: 'local' },
  { id: 'ex-cal-exercise', name: 'Exercise', categoryId: 'cat-exercise', source: 'local' },
  { id: 'ex-cal-work', name: 'Work', categoryId: 'cat-work', source: 'local' },
  { id: 'ex-cal-holidays', name: 'Holidays', categoryId: 'cat-other', source: 'local' },
]

type CalendarKey = 'class' | 'homework' | 'meetings' | 'personal' | 'exercise' | 'work' | 'holidays'

interface Spec {
  id: string
  title: string
  calendar: CalendarKey
  /** Category override; defaults to the calendar's category. */
  categoryId?: string
  day: number
  start?: LocalTime
  end?: LocalTime
  /** Timed events ending after midnight. */
  endDay?: number
  /** All-day events: inclusive last day offset. */
  lastDay?: number
  recurrence?: Recurrence
  priority?: Priority
  busy?: boolean
  location?: string
  description?: string
  tags?: string[]
}

const SPECS: Spec[] = [
  { id: 'ex-evt-hci', title: 'CSCE 436 · HCI', calendar: 'class', day: 0, start: '10:00', end: '10:50', recurrence: { frequency: 'weekly', interval: 1, weekdays: [1, 3, 5] }, priority: 'high', location: 'Room 120', tags: ['course'] },
  { id: 'ex-evt-ds', title: 'Data Structures', calendar: 'class', day: 1, start: '13:00', end: '14:15', recurrence: { frequency: 'weekly', interval: 1, weekdays: [2, 4], untilDate: '' }, location: 'Room 210' },
  { id: 'ex-evt-lab', title: 'Lab section', calendar: 'class', day: 2, start: '15:00', end: '16:50', recurrence: { frequency: 'weekly', interval: 1, weekdays: [3], count: 4 } },
  { id: 'ex-evt-standup', title: 'Team standup', calendar: 'meetings', day: 0, start: '09:00', end: '09:15', recurrence: { frequency: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] } },
  { id: 'ex-evt-office', title: 'Office hours', calendar: 'meetings', day: 3, start: '15:00', end: '16:00', recurrence: { frequency: 'weekly', interval: 2, weekdays: [4] } },
  { id: 'ex-evt-job', title: 'Part-time job', calendar: 'work', day: 5, start: '10:00', end: '14:00', recurrence: { frequency: 'weekly', interval: 1, weekdays: [6] } },
  { id: 'ex-evt-gym', title: 'Gym · strength', calendar: 'exercise', day: 1, start: '07:00', end: '08:00', recurrence: { frequency: 'weekly', interval: 1, weekdays: [2, 4] }, priority: 'low' },
  { id: 'ex-evt-dentist', title: 'Dentist appointment', calendar: 'personal', day: 4, start: '11:30', end: '12:15', priority: 'medium', location: 'Smile Dental, 2nd floor', description: 'Bring insurance card.' },
  { id: 'ex-evt-coffee', title: 'Coffee with Sam', calendar: 'personal', day: 1, start: '16:00', end: '16:30', busy: false },
  { id: 'ex-evt-study', title: 'Study group', calendar: 'homework', day: 4, start: '10:30', end: '11:30', description: 'Overlaps the Friday lecture on purpose.' },
  { id: 'ex-evt-concert', title: 'Concert', calendar: 'personal', day: 5, start: '21:00', end: '00:30', endDay: 6, location: 'City Hall' },
  { id: 'ex-evt-deadline', title: 'Project deadline', calendar: 'homework', day: 9, lastDay: 9, priority: 'high' },
  { id: 'ex-evt-conf', title: 'Design conference', calendar: 'work', categoryId: 'cat-other', day: 15, lastDay: 17, location: 'Convention Center' },
  { id: 'ex-evt-holiday', title: 'Campus holiday', calendar: 'holidays', day: 18, lastDay: 18, busy: false, description: 'Campus closed.' },
  // A crowded day to exercise "+ N more" in the month view.
  { id: 'ex-evt-advising', title: 'Advising', calendar: 'meetings', day: 8, start: '08:00', end: '08:30' },
  { id: 'ex-evt-library', title: 'Library shift', calendar: 'work', day: 8, start: '09:30', end: '11:00' },
  { id: 'ex-evt-call', title: 'Group call', calendar: 'meetings', day: 8, start: '11:30', end: '12:00' },
  { id: 'ex-evt-review', title: 'Peer review', calendar: 'homework', day: 8, start: '14:30', end: '15:30' },
  { id: 'ex-evt-errands', title: 'Errands', calendar: 'personal', day: 8, start: '16:00', end: '17:00' },
  { id: 'ex-evt-yoga', title: 'Yoga', calendar: 'exercise', day: 8, start: '17:30', end: '18:30' },
]

export function buildExampleSnapshot(today: LocalDate, timeZone: string): AppSnapshot {
  const w = startOfWeek(today, 1)
  const day = (n: number) => addDaysToLocalDate(w, n)
  const stamp = instantFromLocal(w, '00:00', timeZone)
  const calendarOf = (key: CalendarKey): Calendar => {
    const calendar = CALENDARS.find((c) => c.id === `ex-cal-${key}`)
    if (!calendar) throw new Error(`Example calendar ${key} missing`)
    return calendar
  }

  const fixedEvents = SPECS.map((spec): FixedEvent => {
    const calendar = calendarOf(spec.calendar)
    const event: FixedEvent = {
      id: spec.id,
      type: 'fixed',
      calendarId: calendar.id,
      categoryId: spec.categoryId ?? calendar.categoryId,
      title: spec.title,
      priority: spec.priority ?? 'unlisted',
      tags: spec.tags ?? [],
      createdAt: stamp,
      updatedAt: stamp,
      busy: spec.busy ?? true,
      span:
        spec.lastDay !== undefined
          ? { allDay: true, startDate: day(spec.day), endDateExclusive: day(spec.lastDay + 1), timeZone }
          : {
              allDay: false,
              start: instantFromLocal(day(spec.day), spec.start ?? '09:00', timeZone),
              end: instantFromLocal(day(spec.endDay ?? spec.day), spec.end ?? '10:00', timeZone),
              timeZone,
            },
    }
    if (spec.recurrence) {
      // "Data Structures" runs until the end of week 4 (relative date resolved here).
      event.recurrence = spec.recurrence.untilDate === '' ? { ...spec.recurrence, untilDate: day(27) } : spec.recurrence
    }
    if (spec.location !== undefined) event.location = spec.location
    if (spec.description !== undefined) event.description = spec.description
    return event
  })

  const recurrenceExceptions: RecurrenceException[] = [
    { eventId: 'ex-evt-hci', originalOccurrenceKey: instantFromLocal(day(2), '10:00', timeZone), cancelled: true },
    {
      eventId: 'ex-evt-standup',
      originalOccurrenceKey: instantFromLocal(day(3), '09:00', timeZone),
      cancelled: false,
      override: {
        title: 'Team standup (moved)',
        span: { allDay: false, start: instantFromLocal(day(3), '09:30', timeZone), end: instantFromLocal(day(3), '09:45', timeZone), timeZone },
      },
    },
  ]

  function task(key: string, title: string, calendarKey: CalendarKey, durationMinutes: number, dueDay: number, dueTime: LocalTime): FlexibleTask {
    const calendar = calendarOf(calendarKey)
    return {
      id: `ex-task-${key}`, type: 'flexible', title, calendarId: calendar.id, categoryId: calendar.categoryId,
      durationMinutes, deadline: instantFromLocal(day(dueDay), dueTime, timeZone), allowSplit: false,
      priority: 'unlisted', tags: [], createdAt: stamp, updatedAt: stamp,
    }
  }
  const lab = { ...task('lab', 'Write lab report', 'homework', 180, 6, '23:59'), allowSplit: true }
  const groceries = task('groceries', 'Grocery run', 'personal', 45, 5, '12:00')
  const flexibleTasks: FlexibleTask[] = [
    task('read', 'Read chapter 5', 'homework', 90, 3, '17:00'),
    lab, groceries,
    { ...task('rent', 'Pay rent', 'personal', 15, 0, '09:00'), completedAt: stamp },
    {
      ...task('presentation', 'Prepare presentation', 'class', 240, 10, '10:00'),
      priority: 'high',
      preferredWindows: [{ daysOfWeek: [1, 2, 3, 4, 5], startTime: '13:00', endTime: '18:00' }],
    },
    task('renew', 'Renew library book', 'personal', 15, -1, '12:00'),
  ]
  const base = createEmptySnapshot(timeZone)
  return {
    ...base,
    calendars: CALENDARS.map((c) => ({ ...c })),
    fixedEvents,
    recurrenceExceptions,
    flexibleTasks,
    taskBlocks: [
      { id: 'ex-block-lab', taskId: lab.id, start: instantFromLocal(day(1), '18:00', timeZone), end: instantFromLocal(day(1), '19:00', timeZone) },
      { id: 'ex-block-groceries', taskId: groceries.id, start: instantFromLocal(day(2), '17:00', timeZone), end: instantFromLocal(day(2), '17:45', timeZone) },
    ],
    preferences: { ...base.preferences, visibleCalendarIds: CALENDARS.map((c) => c.id) },
  }
}
