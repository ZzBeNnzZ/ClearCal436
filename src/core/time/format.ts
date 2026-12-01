import type { ISOInstant, LocalDate } from '../model/types'
import { localTimeOf, weekdayOf } from './dates'

// Deterministic en-US formatting built from zone-aware helpers (no locale-dependent spacing differences).

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const

function parts(date: LocalDate) {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)), weekday: weekdayOf(date) }
}

/** "Monday, November 30" */
export function formatDayHeading(date: LocalDate): string {
  const p = parts(date)
  return `${WEEKDAY_NAMES[p.weekday] ?? ''}, ${MONTH_NAMES[p.month - 1] ?? ''} ${String(p.day)}`
}

/** "Fri, Dec 4" */
export function formatShortDate(date: LocalDate): string {
  const p = parts(date)
  return `${WEEKDAY_SHORT[p.weekday] ?? ''}, ${(MONTH_NAMES[p.month - 1] ?? '').slice(0, 3)} ${String(p.day)}`
}

/** "Nov 29" */
export function formatMonthDay(date: LocalDate): string {
  const p = parts(date)
  return `${(MONTH_NAMES[p.month - 1] ?? '').slice(0, 3)} ${String(p.day)}`
}

/** "December 2026" */
export function formatMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1] ?? ''} ${String(year)}`
}

function clock12(hhmm: string): { text: string; period: 'AM' | 'PM' } {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  const period = h < 12 ? 'AM' : 'PM'
  const hour = h % 12 === 0 ? 12 : h % 12
  return { text: `${String(hour)}:${String(m).padStart(2, '0')}`, period }
}

/** "8:00 AM" */
export function formatTime(instant: ISOInstant, timeZone: string): string {
  const t = clock12(localTimeOf(instant, timeZone))
  return `${t.text} ${t.period}`
}

/** "8:00 – 11:00 AM" or "11:30 AM – 12:15 PM" */
export function formatTimeRange(start: ISOInstant, end: ISOInstant, timeZone: string): string {
  const a = clock12(localTimeOf(start, timeZone))
  const b = clock12(localTimeOf(end, timeZone))
  return a.period === b.period ? `${a.text} – ${b.text} ${b.period}` : `${a.text} ${a.period} – ${b.text} ${b.period}`
}

/** "8:00 AM to 11:00 AM" for accessible names. */
export function spokenTimeRange(start: ISOInstant, end: ISOInstant, timeZone: string): string {
  return `${formatTime(start, timeZone)} to ${formatTime(end, timeZone)}`
}
