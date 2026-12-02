import type { AppSnapshot, ISOInstant, LocalDate } from '../model/types'
import { busyIntervals } from '../schedule/busy'
import { windowsOn } from '../schedule/windows'
import { addDaysToLocalDate, instantFromLocal, localDateOf } from '../time/dates'
import { subtractIntervals, type Interval } from '../time/intervals'
import { applyDisplayFilters } from './displayFilters'
import { agendaItems, type AgendaItem } from './items'
export type { AgendaItem, BlockAgendaItem, EventAgendaItem } from './items'

export const MIN_FREE_GAP_MS = 15 * 60_000

export interface FreeGap {
  start: ISOInstant
  end: ISOInstant
}

export interface DayAgenda {
  allDay: AgendaItem[]
  timed: AgendaItem[]
  freeGaps: FreeGap[]
  /** Items on this date hidden by calendar or priority filters (never silently hidden, FR-015). */
  hiddenCount: number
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
  const result = new Map<LocalDate, AgendaItem[]>()
  for (let d = startDate; d < endDateExclusive; d = addDaysToLocalDate(d, 1)) result.set(d, [])

  for (const item of agendaItems(s, range)) {
    if (opts.visibleOnly && !visible.has(item.calendarId)) continue
    for (const date of datesCovered(item, zone)) result.get(date)?.push(item)
  }
  return result
}

/** Busy time on a date from all calendars (hidden ones included), as merged intervals. */
export function busyOnDate(s: AppSnapshot, date: LocalDate): Interval[] {
  const zone = s.preferences.timeZone
  return busyIntervals(s, { start: instantFromLocal(date, '00:00', zone), end: instantFromLocal(addDaysToLocalDate(date, 1), '00:00', zone) })
}

export function buildDayAgenda(s: AppSnapshot, date: LocalDate): DayAgenda {
  const zone = s.preferences.timeZone
  const all = itemsInRange(s, date, addDaysToLocalDate(date, 1), { visibleOnly: false }).get(date) ?? []
  const { shown: items, hiddenCount } = applyDisplayFilters(all, s, { date })
  const free = subtractIntervals(windowsOn(s.preferences.schedulingWindows, date, zone), busyOnDate(s, date))
  return {
    allDay: items.filter((i) => i.allDay),
    timed: items.filter((i) => !i.allDay),
    freeGaps: free
      .filter((g) => g.end - g.start >= MIN_FREE_GAP_MS)
      .map((g) => ({ start: new Date(g.start).toISOString(), end: new Date(g.end).toISOString() })),
    hiddenCount,
  }
}
