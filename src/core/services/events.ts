import type { AgendaItem } from '../agenda/agenda'
import { itemsInRange } from '../agenda/agenda'
import type { AppSnapshot, FixedEvent, Id, ISOInstant, LocalDate, LocalTime, Priority, Recurrence, RecurrenceException } from '../model/types'
import { expandEvent, type Occurrence } from '../recurrence/expand'
import { isValidLocalDate } from '../time/calendarGrid'
import { addDaysToLocalDate, instantFromLocal, localDateOf, localTimeOf } from '../time/dates'
import type { SnapshotCommand } from './command'
import { err, ok } from './result'

export type RepeatEnds = { kind: 'never' } | { kind: 'on'; date: LocalDate } | { kind: 'after'; count: number }
export type RepeatDraft = { kind: 'none' } | { kind: 'daily' | 'weekly'; interval: number; weekdays: number[]; ends: RepeatEnds }

/** Form-level shape of a fixed event. Keeps exactly what the user typed until it is valid. */
export interface EventDraft {
  title: string
  calendarId: Id
  categoryId: Id
  priority: Priority
  allDay: boolean
  date: LocalDate
  /** All-day only: inclusive last day. */
  endDate: LocalDate
  startTime: LocalTime
  endTime: LocalTime
  endsNextDay: boolean
  busy: boolean
  repeat: RepeatDraft
  location: string
  description: string
  tags: string[]
}

export type EventField =
  | 'title'
  | 'calendarId'
  | 'categoryId'
  | 'date'
  | 'endDate'
  | 'startTime'
  | 'endTime'
  | 'repeat.weekdays'
  | 'repeat.interval'
  | 'repeat.count'
  | 'repeat.date'
export type EventFieldErrors = Partial<Record<EventField, string>>

export type EditScope = 'series' | 'occurrence'

export interface EventContext {
  id: Id
  now: ISOInstant
  timeZone: string
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

function issue(path: string, message: string) {
  return err([{ path, message }])
}

export function emptyDraft(date: LocalDate, s: AppSnapshot): EventDraft {
  const calendar = s.calendars.find((c) => s.preferences.visibleCalendarIds.includes(c.id)) ?? s.calendars[0]
  return {
    title: '',
    calendarId: calendar?.id ?? '',
    categoryId: calendar?.categoryId ?? 'cat-other',
    priority: 'unlisted',
    allDay: false,
    date,
    endDate: date,
    startTime: '09:00',
    endTime: '10:00',
    endsNextDay: false,
    busy: true,
    repeat: { kind: 'none' },
    location: '',
    description: '',
    tags: [],
  }
}

/** Draft for editing a series (`occurrence` null) or one occurrence (its override applied). */
export function draftFromEvent(event: FixedEvent, occurrence: Occurrence | null, timeZone: string): EventDraft {
  const source = occurrence?.event ?? event
  const span = source.span
  const r = event.recurrence
  const repeat: RepeatDraft = r
    ? {
        kind: r.frequency,
        interval: r.interval,
        weekdays: r.weekdays ?? [],
        ends: r.untilDate !== undefined ? { kind: 'on', date: r.untilDate } : r.count !== undefined ? { kind: 'after', count: r.count } : { kind: 'never' },
      }
    : { kind: 'none' }
  const base = {
    title: source.title,
    calendarId: source.calendarId,
    categoryId: source.categoryId,
    priority: source.priority,
    busy: source.busy,
    repeat,
    location: source.location ?? '',
    description: source.description ?? '',
    tags: [...source.tags],
  }
  if (span.allDay) {
    return { ...base, allDay: true, date: span.startDate, endDate: addDaysToLocalDate(span.endDateExclusive, -1), startTime: '09:00', endTime: '10:00', endsNextDay: false }
  }
  const date = localDateOf(span.start, timeZone)
  return {
    ...base,
    allDay: false,
    date,
    endDate: date,
    startTime: localTimeOf(span.start, timeZone),
    endTime: localTimeOf(span.end, timeZone),
    endsNextDay: localDateOf(span.end, timeZone) > date,
  }
}

export function validateEventDraft(d: EventDraft, s: AppSnapshot, timeZone: string): EventFieldErrors {
  const errors: EventFieldErrors = {}
  if (d.title.trim() === '') errors.title = 'Enter a title'
  if (!s.calendars.some((c) => c.id === d.calendarId)) errors.calendarId = 'Choose a calendar'
  if (!s.categories.some((c) => c.id === d.categoryId)) errors.categoryId = 'Choose a category'
  if (!isValidLocalDate(d.date)) errors.date = 'Enter a valid date'

  if (d.allDay) {
    if (!isValidLocalDate(d.endDate)) errors.endDate = 'Enter a valid date'
    else if (!errors.date && d.endDate < d.date) errors.endDate = 'End date must be on or after the start date'
  } else {
    if (!TIME.test(d.startTime)) errors.startTime = 'Enter a valid time'
    if (!TIME.test(d.endTime)) errors.endTime = 'Enter a valid time'
    if (!errors.date && !errors.startTime && !errors.endTime) {
      const { start, end } = timedBounds(d, timeZone)
      if (Date.parse(end) <= Date.parse(start)) errors.endTime = 'End time must be after start time'
    }
  }

  if (d.repeat.kind !== 'none') {
    const r = d.repeat
    if (!Number.isInteger(r.interval) || r.interval < 1 || r.interval > 365) errors['repeat.interval'] = 'Enter a number from 1 to 365'
    if (r.kind === 'weekly' && r.weekdays.length === 0) errors['repeat.weekdays'] = 'Choose at least one day'
    if (r.ends.kind === 'after' && (!Number.isInteger(r.ends.count) || r.ends.count < 1 || r.ends.count > 365)) errors['repeat.count'] = 'Enter a number from 1 to 365'
    if (r.ends.kind === 'on' && (!isValidLocalDate(r.ends.date) || r.ends.date < d.date)) errors['repeat.date'] = 'End date must be after the first event'
  }
  return errors
}

function timedBounds(d: EventDraft, timeZone: string): { start: ISOInstant; end: ISOInstant } {
  return {
    start: instantFromLocal(d.date, d.startTime, timeZone),
    end: instantFromLocal(d.endsNextDay ? addDaysToLocalDate(d.date, 1) : d.date, d.endTime, timeZone),
  }
}

function spanOf(d: EventDraft, timeZone: string): FixedEvent['span'] {
  if (d.allDay) return { allDay: true, startDate: d.date, endDateExclusive: addDaysToLocalDate(d.endDate, 1), timeZone }
  return { allDay: false, ...timedBounds(d, timeZone), timeZone }
}

function recurrenceOf(d: EventDraft): Recurrence | undefined {
  const r = d.repeat
  if (r.kind === 'none') return undefined
  const recurrence: Recurrence = { frequency: r.kind, interval: r.interval }
  if (r.kind === 'weekly') recurrence.weekdays = [...r.weekdays].sort((a, b) => a - b)
  if (r.ends.kind === 'on') recurrence.untilDate = r.ends.date
  if (r.ends.kind === 'after') recurrence.count = r.ends.count
  return recurrence
}

/** Fields shared by a whole event and an occurrence override. Empty optional text is omitted. */
function contentOf(d: EventDraft, timeZone: string) {
  const content: Pick<FixedEvent, 'title' | 'calendarId' | 'categoryId' | 'priority' | 'busy' | 'tags' | 'span'> & Partial<Pick<FixedEvent, 'location' | 'description'>> = {
    title: d.title.trim(),
    calendarId: d.calendarId,
    categoryId: d.categoryId,
    priority: d.priority,
    busy: d.busy,
    tags: d.tags.map((t) => t.trim()).filter(Boolean),
    span: spanOf(d, timeZone),
  }
  if (d.location.trim()) content.location = d.location.trim()
  if (d.description.trim()) content.description = d.description.trim()
  return content
}

function buildEvent(d: EventDraft, id: Id, createdAt: ISOInstant, updatedAt: ISOInstant, timeZone: string): FixedEvent {
  const event: FixedEvent = { id, type: 'fixed', createdAt, updatedAt, ...contentOf(d, timeZone) }
  const recurrence = recurrenceOf(d)
  if (recurrence) event.recurrence = recurrence
  return event
}

function validationFailure(errors: EventFieldErrors) {
  return err(Object.entries(errors).map(([path, message]) => ({ path, message })))
}

export function createEvent(d: EventDraft, ctx: EventContext): SnapshotCommand {
  return (s) => {
    const errors = validateEventDraft(d, s, ctx.timeZone)
    if (Object.keys(errors).length > 0) return validationFailure(errors)
    return ok({ ...s, fixedEvents: [...s.fixedEvents, buildEvent(d, ctx.id, ctx.now, ctx.now, ctx.timeZone)] })
  }
}

/** Exceptions of `eventId` whose original occurrence no longer exists in `updated`. */
function orphanedExceptions(updated: FixedEvent, exceptions: readonly RecurrenceException[]): RecurrenceException[] {
  return exceptions.filter((x) => {
    if (x.eventId !== updated.id) return false
    if (!updated.recurrence) return true
    const zone = updated.span.timeZone
    const date = isValidLocalDate(x.originalOccurrenceKey) ? x.originalOccurrenceKey : localDateOf(x.originalOccurrenceKey, zone)
    const range = { start: instantFromLocal(date, '00:00', zone), end: instantFromLocal(addDaysToLocalDate(date, 1), '00:00', zone) }
    return !expandEvent(updated, [], range).occurrences.some((o) => o.key === x.originalOccurrenceKey)
  })
}

/** How a series update would affect existing single-occurrence edits (shown before saving). */
export function previewSeriesUpdate(s: AppSnapshot, eventId: Id, d: EventDraft, timeZone: string): { removedExceptions: number } {
  const existing = s.fixedEvents.find((e) => e.id === eventId)
  if (!existing) return { removedExceptions: 0 }
  const updated = buildEvent(d, existing.id, existing.createdAt, existing.updatedAt, timeZone)
  return { removedExceptions: orphanedExceptions(updated, s.recurrenceExceptions).length }
}

export function updateEvent(eventId: Id, d: EventDraft, scope: EditScope, occurrenceKey: string | null, ctx: EventContext): SnapshotCommand {
  return (s) => {
    const existing = s.fixedEvents.find((e) => e.id === eventId)
    if (!existing) return issue('fixedEvents', 'This event no longer exists.')
    const errors = validateEventDraft(d, s, ctx.timeZone)
    if (Object.keys(errors).length > 0) return validationFailure(errors)

    if (scope === 'occurrence') {
      if (occurrenceKey === null || !existing.recurrence) return issue('occurrenceKey', 'Choose which occurrence to change.')
      const override = contentOf(d, ctx.timeZone)
      const others = s.recurrenceExceptions.filter((x) => !(x.eventId === eventId && x.originalOccurrenceKey === occurrenceKey))
      return ok({ ...s, recurrenceExceptions: [...others, { eventId, originalOccurrenceKey: occurrenceKey, cancelled: false, override }] })
    }

    const updated = buildEvent(d, existing.id, existing.createdAt, ctx.now, ctx.timeZone)
    const orphaned = new Set(orphanedExceptions(updated, s.recurrenceExceptions))
    return ok({
      ...s,
      fixedEvents: s.fixedEvents.map((e) => (e.id === eventId ? updated : e)),
      recurrenceExceptions: s.recurrenceExceptions.filter((x) => !orphaned.has(x)),
    })
  }
}

export function deleteEvent(eventId: Id, scope: EditScope, occurrenceKey: string | null): SnapshotCommand {
  return (s) => {
    const existing = s.fixedEvents.find((e) => e.id === eventId)
    if (!existing) return issue('fixedEvents', 'This event no longer exists.')
    if (scope === 'occurrence' && existing.recurrence) {
      if (occurrenceKey === null) return issue('occurrenceKey', 'Choose which occurrence to delete.')
      const others = s.recurrenceExceptions.filter((x) => !(x.eventId === eventId && x.originalOccurrenceKey === occurrenceKey))
      return ok({ ...s, recurrenceExceptions: [...others, { eventId, originalOccurrenceKey: occurrenceKey, cancelled: true }] })
    }
    return ok({
      ...s,
      fixedEvents: s.fixedEvents.filter((e) => e.id !== eventId),
      recurrenceExceptions: s.recurrenceExceptions.filter((x) => x.eventId !== eventId),
    })
  }
}

const OVERLAP_HORIZON_DAYS = 56

/** Busy timed items that a (busy, timed) draft would overlap within its first 8 weeks (SPEC §4.2 explicit overlap confirmation). */
export function findOverlaps(s: AppSnapshot, d: EventDraft, ignoreEventId: Id | null, timeZone: string): AgendaItem[] {
  if (!d.busy || d.allDay) return []
  if (Object.keys(validateEventDraft(d, s, timeZone)).length > 0) return []
  const probe = buildEvent(d, '__draft__', '1970-01-01T00:00:00.000Z', '1970-01-01T00:00:00.000Z', timeZone)
  const lastDate = addDaysToLocalDate(d.date, OVERLAP_HORIZON_DAYS)
  const range = { start: instantFromLocal(d.date, '00:00', timeZone), end: instantFromLocal(lastDate, '00:00', timeZone) }
  const draftIntervals = expandEvent(probe, [], range).occurrences.map((o) => ({ start: Date.parse(o.start), end: Date.parse(o.end) }))
  const items = itemsInRange(s, d.date, lastDate, { visibleOnly: false })

  const found = new Map<string, AgendaItem>()
  for (const list of items.values()) {
    for (const item of list) {
      if (!item.busy || item.allDay || item.occurrence.eventId === ignoreEventId) continue
      const start = Date.parse(item.start)
      const end = Date.parse(item.end)
      if (draftIntervals.some((i) => i.start < end && start < i.end)) found.set(item.occurrence.eventId, found.get(item.occurrence.eventId) ?? item)
    }
  }
  return [...found.values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}
