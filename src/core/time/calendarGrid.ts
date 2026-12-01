import type { LocalDate, WeekStart } from '../model/types'
import { addDaysToLocalDate, startOfWeek } from './dates'

const pad = (n: number) => String(n).padStart(2, '0')

export function isValidLocalDate(value: string): value is LocalDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [, y = '', m = '', d = ''] = match
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)))
  return date.getUTCFullYear() === Number(y) && date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d)
}

export function firstOfMonth(year: number, month: number): LocalDate {
  return `${String(year)}-${pad(month)}-01`
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Weeks covering the month, each 7 dates. Row count (4–6) is derived, never assumed (FR-015). */
export function monthGrid(year: number, month: number, weekStartsOn: WeekStart): LocalDate[][] {
  const last = `${String(year)}-${pad(month)}-${pad(daysInMonth(year, month))}`
  const rows: LocalDate[][] = []
  let cursor = startOfWeek(firstOfMonth(year, month), weekStartsOn)
  while (cursor <= last) {
    rows.push(weekDates(cursor, weekStartsOn))
    cursor = addDaysToLocalDate(cursor, 7)
  }
  return rows
}

export function weekDates(date: LocalDate, weekStartsOn: WeekStart): LocalDate[] {
  const start = startOfWeek(date, weekStartsOn)
  return Array.from({ length: 7 }, (_, i) => addDaysToLocalDate(start, i))
}

/** Stable key of the week containing `date`: the week's first date. */
export function weekKey(date: LocalDate, weekStartsOn: WeekStart): LocalDate {
  return startOfWeek(date, weekStartsOn)
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function yearMonthOf(date: LocalDate): { year: number; month: number } {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) }
}
