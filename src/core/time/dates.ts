import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import type { ISOInstant, LocalDate, LocalEndTime, WeekStart } from '../model/types'

// All date math goes through this module (CLAUDE.md §6). Never use host-zone Date arithmetic elsewhere.

function parseLocalDate(date: LocalDate): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number)
  if (y === undefined || m === undefined || d === undefined) throw new Error(`Invalid local date "${date}"`)
  return [y, m, d]
}

/** LocalDate arithmetic happens at UTC noon so no zone or DST can shift the calendar day. */
function utcNoon(date: LocalDate): Date {
  const [y, m, d] = parseLocalDate(date)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

function toLocalDate(utcNoonDate: Date): LocalDate {
  return utcNoonDate.toISOString().slice(0, 10)
}

/**
 * Convert a wall-clock time in a zone to a UTC instant. "24:00" is the next day's 00:00.
 * A nonexistent DST time shifts forward by the gap (Temporal "compatible"); an ambiguous one resolves to the earlier instant.
 */
export function instantFromLocal(date: LocalDate, time: LocalEndTime, timeZone: string): ISOInstant {
  if (time === '24:00') return instantFromLocal(addDaysToLocalDate(date, 1), '00:00', timeZone)
  const [y, m, d] = parseLocalDate(date)
  const [h, min] = time.split(':').map(Number)
  if (h === undefined || min === undefined) throw new Error(`Invalid local time "${time}"`)
  return new Date(new TZDate(y, m - 1, d, h, min, timeZone).getTime()).toISOString()
}

export function localDateOf(instant: ISOInstant, timeZone: string): LocalDate {
  return format(new TZDate(Date.parse(instant), timeZone), 'yyyy-MM-dd')
}

export function localTimeOf(instant: ISOInstant, timeZone: string): string {
  return format(new TZDate(Date.parse(instant), timeZone), 'HH:mm')
}

export function addDaysToLocalDate(date: LocalDate, days: number): LocalDate {
  const d = utcNoon(date)
  d.setUTCDate(d.getUTCDate() + days)
  return toLocalDate(d)
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(date: LocalDate): number {
  return utcNoon(date).getUTCDay()
}

export function startOfWeek(date: LocalDate, weekStartsOn: WeekStart): LocalDate {
  const back = (weekdayOf(date) - weekStartsOn + 7) % 7
  return addDaysToLocalDate(date, -back)
}
