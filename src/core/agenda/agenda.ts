import type { AppSnapshot, CalendarSource, Id, ISOInstant, LocalDate, Priority, TimeWindow } from '../model/types'
import { expandEvent, type Occurrence } from '../recurrence/expand'
import { addDaysToLocalDate, instantFromLocal, localDateOf, weekdayOf } from '../time/dates'
import { mergeIntervals, subtractIntervals, type Interval } from '../time/intervals'

export const MIN_FREE_GAP_MS = 15 * 60_000

/** One displayable item on a date. Phase 2 adds `kind: 'block'` for task blocks. */
export interface AgendaItem {
  kind: 'event'
  /** `${eventId}|${occurrenceKey}`: unique per occurrence. */
  id: string
  occurrence: Occurrence
  calendarId: Id
  categoryId: Id
  title: string
  priority: Priority
  allDay: boolean
  start: ISOInstant
  end: ISOInstant
  busy: boolean
  source: CalendarSource
}

export interface FreeGap {
  start: ISOInstant
  end: ISOInstant
}

export interface DayAgenda {
  allDay: AgendaItem[]
  timed: AgendaItem[]
  freeGaps: FreeGap[]
}

function toItem(o: Occurrence, source: CalendarSource): AgendaItem {
  return {
    kind: 'event',
    id: `${o.eventId}|${o.key}`,
    occurrence: o,
    calendarId: o.event.calendarId,
    categoryId: o.event.categoryId,
    title: o.event.title,
    priority: o.event.priority,
    allDay: o.allDay,
    start: o.start,
    end: o.end,
    busy: o.event.busy,
    source,
  }
}

function compareItems(a: AgendaItem, b: AgendaItem): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
  return Date.parse(a.start) - Date.parse(b.start) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
}

/** Local dates (in the display zone) that an item covers. */
function datesCovered(item: AgendaItem, timeZone: string): LocalDate[] {
  const first = item.allDay ? item.occurrence.startDate : localDateOf(item.start, timeZone)
  const lastExclusive = item.allDay
    ? item.occurrence.endDateExclusive
    : addDaysToLocalDate(localDateOf(new Date(Date.parse(item.end) - 1).toISOString(), timeZone), 1)
  const dates: LocalDate[] = []
  for (let d = first; d < lastExclusive; d = addDaysToLocalDate(d, 1)) dates.push(d)
  return dates
}

/**
 * The single source of displayed items for every view (SPEC §6.1). Keys cover every date in the range.
 * `visibleOnly` applies calendar visibility; scheduling and free time always use all items.
 */
export function itemsInRange(s: AppSnapshot, startDate: LocalDate, endDateExclusive: LocalDate, opts: { visibleOnly: boolean }): Map<LocalDate, AgendaItem[]> {
  const zone = s.preferences.timeZone
  const range = { start: instantFromLocal(startDate, '00:00', zone), end: instantFromLocal(endDateExclusive, '00:00', zone) }
  const visible = new Set(s.preferences.visibleCalendarIds)
  const sourceOf = new Map(s.calendars.map((c) => [c.id, c.source]))

  const result = new Map<LocalDate, AgendaItem[]>()
  for (let d = startDate; d < endDateExclusive; d = addDaysToLocalDate(d, 1)) result.set(d, [])

  for (const event of s.fixedEvents) {
    if (opts.visibleOnly && !visible.has(event.calendarId)) continue
    for (const occurrence of expandEvent(event, s.recurrenceExceptions, range).occurrences) {
      const item = toItem(occurrence, sourceOf.get(occurrence.event.calendarId) ?? 'local')
      for (const date of datesCovered(item, zone)) result.get(date)?.push(item)
    }
  }
  for (const list of result.values()) list.sort(compareItems)
  return result
}

function windowsOn(windows: readonly TimeWindow[], date: LocalDate, timeZone: string): Interval[] {
  const weekday = weekdayOf(date)
  return windows
    .filter((w) => w.daysOfWeek.includes(weekday) && (w.startDate === undefined || date >= w.startDate) && (w.endDate === undefined || date <= w.endDate))
    .map((w) => ({ start: Date.parse(instantFromLocal(date, w.startTime, timeZone)), end: Date.parse(instantFromLocal(date, w.endTime, timeZone)) }))
}

/** Busy time on a date from all calendars (hidden ones included), as merged intervals. */
export function busyOnDate(s: AppSnapshot, date: LocalDate): Interval[] {
  const items = itemsInRange(s, date, addDaysToLocalDate(date, 1), { visibleOnly: false }).get(date) ?? []
  return mergeIntervals(items.filter((i) => i.busy).map((i) => ({ start: Date.parse(i.start), end: Date.parse(i.end) })))
}

export function buildDayAgenda(s: AppSnapshot, date: LocalDate): DayAgenda {
  const zone = s.preferences.timeZone
  const items = itemsInRange(s, date, addDaysToLocalDate(date, 1), { visibleOnly: true }).get(date) ?? []
  const free = subtractIntervals(mergeIntervals(windowsOn(s.preferences.schedulingWindows, date, zone)), busyOnDate(s, date))
  return {
    allDay: items.filter((i) => i.allDay),
    timed: items.filter((i) => !i.allDay),
    freeGaps: free
      .filter((g) => g.end - g.start >= MIN_FREE_GAP_MS)
      .map((g) => ({ start: new Date(g.start).toISOString(), end: new Date(g.end).toISOString() })),
  }
}
