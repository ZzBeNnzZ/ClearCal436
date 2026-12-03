import { localDateOf } from '../time/dates'
import type { Priority, Recurrence } from '../model/types'
import { formatDayHeading, formatShortDate, formatTimeRange } from '../time/format'
import type { AgendaItem } from './agenda'

export const PRIORITY_LABEL: Record<Priority, string | null> = {
  high: 'High Priority',
  medium: 'Medium Priority',
  low: 'Low Priority',
  unlisted: null,
}

/** Visible time text: "8:00 – 11:00 AM" or "All day". */
export function itemTimeText(item: AgendaItem, timeZone: string): string {
  return item.allDay ? 'All day' : formatTimeRange(item.start, item.end, timeZone)
}

export function itemStartDate(item: AgendaItem, timeZone: string): string {
  return item.allDay ? item.occurrence.startDate : localDateOf(item.start, timeZone)
}

/** "Monday November 30" for the item's first local day. */
export function itemDayLabel(item: AgendaItem, timeZone: string): string {
  return formatDayHeading(itemStartDate(item, timeZone)).replace(',', '')
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** "Repeats weekly on Mon, Wed, Fri", "Repeats every 2 weeks on Thu, 4 times", "Repeats daily until Dec 20, 2026". */
export function describeRecurrence(r: Recurrence | undefined): string | null {
  if (!r) return null
  const unit = r.frequency === 'daily' ? 'day' : 'week'
  let text = r.interval === 1 ? `Repeats ${r.frequency}` : `Repeats every ${String(r.interval)} ${unit}s`
  if (r.frequency === 'weekly' && r.weekdays && r.weekdays.length > 0) text += ` on ${r.weekdays.map((d) => DAY_SHORT[d] ?? '').join(', ')}`
  if (r.count !== undefined) text += `, ${String(r.count)} times`
  if (r.untilDate !== undefined) text += ` until ${formatShortDate(r.untilDate)}`
  return text
}
