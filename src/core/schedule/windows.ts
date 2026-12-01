import type { LocalDate, TimeWindow } from '../model/types'
import { addDaysToLocalDate, instantFromLocal, localDateOf, weekdayOf } from '../time/dates'
import { subtractIntervals, type Interval } from '../time/intervals'

/** A window's optional date bounds are inclusive in the workspace's time zone. */
export function windowsOn(windows: readonly TimeWindow[], date: LocalDate, timeZone: string): Interval[] {
  const weekday = weekdayOf(date)
  return windows
    .filter((w) => w.daysOfWeek.includes(weekday) && (!w.startDate || date >= w.startDate) && (!w.endDate || date <= w.endDate))
    .map((w) => ({ start: Date.parse(instantFromLocal(date, w.startTime, timeZone)), end: Date.parse(instantFromLocal(date, w.endTime, timeZone)) }))
}

export function fitsWindows(windows: readonly TimeWindow[], start: string, end: string, zone: string): boolean {
  const range = { start: Date.parse(start), end: Date.parse(end) }
  const first = localDateOf(start, zone)
  const last = localDateOf(new Date(range.end - 1).toISOString(), zone)
  for (let day = first; day <= last; day = addDaysToLocalDate(day, 1)) {
    const part = {
      start: Math.max(range.start, Date.parse(instantFromLocal(day, '00:00', zone))),
      end: Math.min(range.end, Date.parse(instantFromLocal(day, '24:00', zone))),
    }
    if (subtractIntervals([part], windowsOn(windows, day, zone)).length > 0) return false
  }
  return true
}
