import { createEmptySnapshot } from '../core/model/defaults'
import type { AppSnapshot, FixedEvent, FlexibleTask, Id, ISOInstant, LocalDate, LocalTime, RecurrenceException, TaskBlock } from '../core/model/types'
import { instantFromLocal } from '../core/time/dates'

export const ZONE = 'America/Chicago'

/** A zone-local wall time as an ISO instant. */
export const at = (date: LocalDate, time: LocalTime, zone = ZONE): ISOInstant => instantFromLocal(date, time, zone)
export const clock = (date: LocalDate, time: LocalTime, zone = ZONE): Date => new Date(at(date, time, zone))

/** Empty workspace with one visible calendar "cal-a" and the default 7 AM to midnight windows. */
export function baseSnapshot(zone = ZONE): AppSnapshot {
  const s = createEmptySnapshot(zone)
  return {
    ...s,
    calendars: [{ id: 'cal-a', name: 'A', categoryId: 'cat-other', source: 'local' }],
    preferences: { ...s.preferences, visibleCalendarIds: ['cal-a'] },
  }
}

export function makeTask(id: Id, over: Partial<FlexibleTask> = {}): FlexibleTask {
  return {
    id,
    type: 'flexible',
    calendarId: 'cal-a',
    categoryId: 'cat-other',
    title: id,
    priority: 'unlisted',
    tags: [],
    createdAt: at('2026-11-01', '00:00'),
    updatedAt: at('2026-11-01', '00:00'),
    durationMinutes: 60,
    deadline: at('2026-12-04', '17:00'),
    allowSplit: false,
    ...over,
  }
}

export const makeBlock = (id: Id, taskId: Id, start: ISOInstant, end: ISOInstant): TaskBlock => ({ id, taskId, start, end })

export function makeEvent(id: Id, over: Partial<FixedEvent> & { start?: ISOInstant; end?: ISOInstant } = {}): FixedEvent {
  const { start = at('2026-12-01', '10:00'), end = at('2026-12-01', '11:00'), ...rest } = over
  return {
    id,
    type: 'fixed',
    calendarId: 'cal-a',
    categoryId: 'cat-other',
    title: id,
    priority: 'unlisted',
    tags: [],
    createdAt: at('2026-11-01', '00:00'),
    updatedAt: at('2026-11-01', '00:00'),
    busy: true,
    span: { allDay: false, start, end, timeZone: ZONE },
    ...rest,
  }
}

export function withItems(
  s: AppSnapshot,
  items: { tasks?: FlexibleTask[]; blocks?: TaskBlock[]; events?: FixedEvent[]; exceptions?: RecurrenceException[] },
): AppSnapshot {
  return {
    ...s,
    flexibleTasks: [...s.flexibleTasks, ...(items.tasks ?? [])],
    taskBlocks: [...s.taskBlocks, ...(items.blocks ?? [])],
    fixedEvents: [...s.fixedEvents, ...(items.events ?? [])],
    recurrenceExceptions: [...s.recurrenceExceptions, ...(items.exceptions ?? [])],
  }
}
