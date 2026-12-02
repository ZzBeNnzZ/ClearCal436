import { mergeIntervals, type Interval } from '../time/intervals'

/** Immutable helpers over sorted, merged interval lists. Search states share them, so backtracking restores availability for free. */
export const addBlocks = (occupied: readonly Interval[], blocks: readonly Interval[]): Interval[] => mergeIntervals([...occupied, ...blocks])

/** Index of the first interval whose end is after `ms`. */
function firstEndingAfter(list: readonly Interval[], ms: number): number {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((list[mid] as Interval).end <= ms) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function overlapMs(list: readonly Interval[], interval: Interval): number {
  let total = 0
  for (let i = firstEndingAfter(list, interval.start); i < list.length; i++) {
    const item = list[i] as Interval
    if (item.start >= interval.end) break
    total += Math.min(item.end, interval.end) - Math.max(item.start, interval.start)
  }
  return total
}

export const overlapsAny = (list: readonly Interval[], interval: Interval): boolean => overlapMs(list, interval) > 0

export const expandIntervals = (list: readonly Interval[], by: number): Interval[] => mergeIntervals(list.map((i) => ({ start: i.start - by, end: i.end + by })))

/** The interval lies entirely inside one interval of the list. */
export function containsInterval(list: readonly Interval[], interval: Interval): boolean {
  const i = firstEndingAfter(list, interval.start)
  const item = list[i]
  return item !== undefined && item.start <= interval.start && interval.end <= item.end
}
