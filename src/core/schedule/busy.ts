import { expandAgenda, type AgendaItem } from '../agenda/items'
import type { AppSnapshot, Id } from '../model/types'
import type { Range } from '../recurrence/expand'
import { mergeIntervals, type Interval } from '../time/intervals'

interface BusyOptions {
  excludeTaskId?: Id
  excludeBlockId?: Id
  /** Exclude several specific blocks (used when future blocks may be moved). */
  excludeBlockIds?: ReadonlySet<Id>
  /** Test hook for the recurrence occurrence limit. */
  maxOccurrences?: number
}

function isBusy(i: AgendaItem, opts: BusyOptions): boolean {
  if (!i.busy) return false
  if (i.kind === 'event') return true
  return i.taskId !== opts.excludeTaskId && i.blockId !== opts.excludeBlockId && !opts.excludeBlockIds?.has(i.blockId)
}

/** Busy items and the events whose recurrence expansion was truncated (so busy time may be missing). */
function collectBusy(s: AppSnapshot, range: Range, opts: BusyOptions): { items: AgendaItem[]; truncatedEventIds: Id[] } {
  const { items, truncatedEventIds } = expandAgenda(s, range, opts.maxOccurrences === undefined ? {} : { maxOccurrences: opts.maxOccurrences })
  return { items: items.filter((i) => isBusy(i, opts)), truncatedEventIds }
}

const toIntervals = (items: AgendaItem[]): Interval[] => mergeIntervals(items.map((i) => ({ start: Date.parse(i.start), end: Date.parse(i.end) })))

/** Named commitments, including hidden calendars. Exclusions support moving a block and replanning a task. */
export function busyItems(s: AppSnapshot, range: Range, opts: BusyOptions = {}): AgendaItem[] {
  return collectBusy(s, range, opts).items
}

export function busyIntervals(s: AppSnapshot, range: Range, opts?: BusyOptions): Interval[] {
  return toIntervals(collectBusy(s, range, opts ?? {}).items)
}

/** Busy intervals that also say whether any event's expansion was truncated. The scheduler must treat that as an error. */
export function checkedBusyIntervals(s: AppSnapshot, range: Range, opts: BusyOptions = {}): { intervals: Interval[]; truncatedEventIds: Id[] } {
  const { items, truncatedEventIds } = collectBusy(s, range, opts)
  return { intervals: toIntervals(items), truncatedEventIds }
}
