import type { FixedEvent, Id, ISOInstant, LocalDate, RecurrenceException } from '../model/types'
import { addDaysToLocalDate, instantFromLocal, localDateOf, localTimeOf, startOfWeek, weekdayOf } from '../time/dates'

export const MAX_OCCURRENCES = 1000

export interface Occurrence {
  eventId: Id
  /** Original start ISO (timed) or LocalDate (all-day); stable even when the occurrence is moved. */
  key: string
  allDay: boolean
  start: ISOInstant
  end: ISOInstant
  /** Local dates covered, half-open. */
  startDate: LocalDate
  endDateExclusive: LocalDate
  /** The event with this occurrence's override applied. */
  event: FixedEvent
  isException: boolean
}

export interface Range {
  start: ISOInstant
  end: ISOInstant
}

const DAY_MS = 86_400_000

function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY_MS)
}

function occurrenceFromSpan(event: FixedEvent, key: string, isException: boolean): Occurrence {
  const span = event.span
  if (span.allDay) {
    return {
      eventId: event.id,
      key,
      allDay: true,
      start: instantFromLocal(span.startDate, '00:00', span.timeZone),
      end: instantFromLocal(span.endDateExclusive, '00:00', span.timeZone),
      startDate: span.startDate,
      endDateExclusive: span.endDateExclusive,
      event,
      isException,
    }
  }
  const lastInstant = new Date(Date.parse(span.end) - 1).toISOString()
  return {
    eventId: event.id,
    key,
    allDay: false,
    start: span.start,
    end: span.end,
    startDate: localDateOf(span.start, span.timeZone),
    endDateExclusive: addDaysToLocalDate(localDateOf(lastInstant, span.timeZone), 1),
    event,
    isException,
  }
}

/** Build the generated (un-overridden) occurrence on local date `date`. */
function generated(event: FixedEvent, date: LocalDate): { key: string; event: FixedEvent } {
  const span = event.span
  if (span.allDay) {
    const lengthDays = daysBetween(span.startDate, span.endDateExclusive)
    return { key: date, event: { ...event, span: { ...span, startDate: date, endDateExclusive: addDaysToLocalDate(date, lengthDays) } } }
  }
  // Keep local wall-clock time across DST; preserve duration in milliseconds.
  const start = instantFromLocal(date, localTimeOf(span.start, span.timeZone), span.timeZone)
  const end = new Date(Date.parse(start) + (Date.parse(span.end) - Date.parse(span.start))).toISOString()
  return { key: start, event: { ...event, span: { ...span, start, end } } }
}

function applyException(base: FixedEvent, exception: RecurrenceException | undefined): FixedEvent {
  if (!exception?.override) return base
  // Identity, type and recurrence never come from an override.
  const { id: _id, type: _type, recurrence: _recurrence, ...override } = exception.override
  return { ...base, ...override }
}

function overlaps(o: Occurrence, range: Range): boolean {
  return Date.parse(o.start) < Date.parse(range.end) && Date.parse(o.end) > Date.parse(range.start)
}

/**
 * Expand one fixed event into occurrences overlapping `range` (half-open), applying cancelled and moved exceptions.
 * Bounded: at most `limit` (default MAX_OCCURRENCES) per call, reported via `truncated`.
 */
export function expandEvent(
  event: FixedEvent,
  exceptions: readonly RecurrenceException[],
  range: Range,
  limit: number = MAX_OCCURRENCES,
): { occurrences: Occurrence[]; truncated: boolean } {
  const recurrence = event.recurrence
  if (!recurrence) {
    const single = occurrenceFromSpan(event, event.span.allDay ? event.span.startDate : event.span.start, false)
    return { occurrences: overlaps(single, range) ? [single] : [], truncated: false }
  }

  const zone = event.span.timeZone
  const firstDate = event.span.allDay ? event.span.startDate : localDateOf(event.span.start, zone)
  const firstOccurrence = occurrenceFromSpan(event, '', false)
  const spanDays = daysBetween(firstOccurrence.startDate, firstOccurrence.endDateExclusive)
  const weekdays = recurrence.frequency === 'weekly' ? (recurrence.weekdays ?? [weekdayOf(firstDate)]) : null
  const firstWeek = startOfWeek(firstDate, 0)
  const byKey = new Map(exceptions.filter((x) => x.eventId === event.id).map((x) => [x.originalOccurrenceKey, x]))

  const rangeLastDate = addDaysToLocalDate(localDateOf(range.end, zone), 1)
  // Counting needs every occurrence from the first; otherwise start shortly before the range (multi-day spans and moved overrides).
  const earliestUseful = addDaysToLocalDate(localDateOf(range.start, zone), -(spanDays + 7))
  let date = recurrence.count !== undefined || earliestUseful < firstDate ? firstDate : earliestUseful

  const occurrences: Occurrence[] = []
  let generatedCount = 0
  let truncated = false

  for (; date <= rangeLastDate; date = addDaysToLocalDate(date, 1)) {
    if (recurrence.untilDate !== undefined && date > recurrence.untilDate) break
    if (recurrence.count !== undefined && generatedCount >= recurrence.count) break
    const matches =
      weekdays === null
        ? daysBetween(firstDate, date) % recurrence.interval === 0
        : weekdays.includes(weekdayOf(date)) && (daysBetween(firstWeek, startOfWeek(date, 0)) / 7) % recurrence.interval === 0
    if (!matches) continue
    generatedCount += 1

    const base = generated(event, date)
    const exception = byKey.get(base.key)
    if (exception?.cancelled) continue
    const occurrence = occurrenceFromSpan(applyException(base.event, exception), base.key, exception !== undefined)
    if (!overlaps(occurrence, range)) continue
    if (occurrences.length >= limit) {
      truncated = true
      break
    }
    occurrences.push(occurrence)
  }

  occurrences.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  return { occurrences, truncated }
}
