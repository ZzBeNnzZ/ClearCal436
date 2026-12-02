import { subtractIntervals, type Interval } from '../time/intervals'
import { roundUpToSlot, SLOT_MS } from './windows'

/** Time inside the windows that no commitment or accepted block uses. */
export function freeIntervals(windows: readonly Interval[], busy: readonly Interval[]): Interval[] {
  return subtractIntervals(windows, busy)
}

/**
 * Quarter-hour starts that fit `durationMs` inside `free`, earliest first. The grid is epoch-aligned,
 * which equals local :00/:15/:30/:45 in every zone (see roundUpToSlot), so no zone is needed.
 */
export function* slotStarts(free: Interval, durationMs: number): Generator<number> {
  for (let start = roundUpToSlot(free.start); start + durationMs <= free.end; start += SLOT_MS) yield start
}
