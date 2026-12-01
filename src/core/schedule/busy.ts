import { agendaItems, type AgendaItem } from '../agenda/items'
import type { AppSnapshot, Id } from '../model/types'
import type { Range } from '../recurrence/expand'
import { mergeIntervals, type Interval } from '../time/intervals'

interface BusyOptions {
  excludeTaskId?: Id
  excludeBlockId?: Id
}

/** Named commitments, including hidden calendars. Exclusions support moving a block and replanning a task. */
export function busyItems(s: AppSnapshot, range: Range, opts: BusyOptions = {}): AgendaItem[] {
  return agendaItems(s, range).filter((i) => i.busy && (i.kind === 'event' || (i.taskId !== opts.excludeTaskId && i.blockId !== opts.excludeBlockId)))
}

export function busyIntervals(s: AppSnapshot, range: Range, opts?: BusyOptions): Interval[] {
  return mergeIntervals(busyItems(s, range, opts).map((i) => ({ start: Date.parse(i.start), end: Date.parse(i.end) })))
}
