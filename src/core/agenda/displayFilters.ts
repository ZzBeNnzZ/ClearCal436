import { PRIORITIES, type AppSnapshot, type LocalDate, type Priority } from '../model/types'
import { addDaysToLocalDate, startOfWeek } from '../time/dates'
import { formatMonthDay } from '../time/format'
import { itemStartDate } from './describe'
import type { AgendaItem } from './items'

// Display-only filters (FR-015, FR-016). Busy time, free time and the scheduler never use these (SPEC §6.1).

export interface DisplayFilterOptions {
  /** Apply the week filter (month view only). */
  weeks?: boolean
  /** The date cell being filtered; defaults to the item's first local day. */
  date?: LocalDate
}

export const PRIORITY_NAME: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low', unlisted: 'Unlisted' }

/** The first day of the week containing `date`, using the user's week start. */
export function weekKeyOf(date: LocalDate, s: AppSnapshot): LocalDate {
  return startOfWeek(date, s.preferences.weekStartsOn)
}

export function applyDisplayFilters(items: readonly AgendaItem[], s: AppSnapshot, opts: DisplayFilterOptions = {}): { shown: AgendaItem[]; hiddenCount: number } {
  const prefs = s.preferences
  const calendars = new Set(prefs.visibleCalendarIds)
  const priorities = new Set(prefs.visiblePriorities)
  const weeks = opts.weeks && prefs.visibleWeekKeys.length > 0 ? new Set(prefs.visibleWeekKeys) : null
  const shown = items.filter((item) =>
    calendars.has(item.calendarId)
    && priorities.has(item.priority)
    && (!weeks || weeks.has(weekKeyOf(opts.date ?? itemStartDate(item, prefs.timeZone), s))))
  return { shown, hiddenCount: items.length - shown.length }
}

function hiddenCalendars(s: AppSnapshot) {
  const visible = new Set(s.preferences.visibleCalendarIds)
  return s.calendars.filter((c) => !visible.has(c.id))
}

function prioritiesFiltered(s: AppSnapshot) {
  return PRIORITIES.some((p) => !s.preferences.visiblePriorities.includes(p))
}

export function filtersActive(s: AppSnapshot, opts: { weeks?: boolean } = {}): boolean {
  return prioritiesFiltered(s) || hiddenCalendars(s).length > 0 || (opts.weeks === true && s.preferences.visibleWeekKeys.length > 0)
}

/** "Showing: High, Low priority · Weeks of Nov 29 – Dec 5 · Calendars hidden: Work", or null when nothing is filtered. */
export function describeActiveFilters(s: AppSnapshot, opts: { weeks?: boolean } = {}): string | null {
  const shownParts: string[] = []
  if (prioritiesFiltered(s)) {
    const names = PRIORITIES.filter((p) => s.preferences.visiblePriorities.includes(p)).map((p) => PRIORITY_NAME[p])
    shownParts.push(names.length > 0 ? `${names.join(', ')} priority` : 'no priorities')
  }
  if (opts.weeks && s.preferences.visibleWeekKeys.length > 0) {
    const weeks = [...s.preferences.visibleWeekKeys].sort().map((key) => `${formatMonthDay(key)} – ${formatMonthDay(addDaysToLocalDate(key, 6))}`)
    shownParts.push(`Weeks of ${weeks.join(', ')}`)
  }
  const parts = shownParts.length > 0 ? [`Showing: ${shownParts.join(' · ')}`] : []
  const hidden = hiddenCalendars(s)
  if (hidden.length > 0) parts.push(`Calendars hidden: ${hidden.map((c) => c.name).join(', ')}`)
  return parts.length > 0 ? parts.join(' · ') : null
}
