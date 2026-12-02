import type { AgendaItem } from '../../core/agenda/agenda'
import { formatTimeRange } from '../../core/time/format'

/** "Conflicts with Advising (12:00 – 12:30 PM)" */
export function conflictText(items: readonly AgendaItem[], timeZone: string): string {
  return `Conflicts with ${items.map((i) => `${i.title} (${formatTimeRange(i.start, i.end, timeZone)})`).join(' and ')}`
}
