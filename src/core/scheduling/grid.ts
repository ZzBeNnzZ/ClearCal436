import type { Interval } from '../time/intervals'
import { GRID_MS } from './constants'

/**
 * The single time-granularity policy shared by generation and validation (SPEC §4.2): block starts are grid points,
 * durations are exact whole minutes, ends may be off-grid. A free interval [a, b) can host a block of L minutes only
 * if the first grid point at or after a, plus L, is at most b.
 */
// `|| 0` turns a negative zero into 0.
export const alignUp = (ms: number): number => Math.ceil(ms / GRID_MS) * GRID_MS || 0
export const alignDown = (ms: number): number => Math.floor(ms / GRID_MS) * GRID_MS || 0
export const isOnGrid = (ms: number): boolean => ms % GRID_MS === 0

/** The latest grid-aligned start of an `minutes` long block inside the interval, or null if it does not fit. */
export function latestStartIn(interval: Interval, minutes: number): number | null {
  const latest = alignDown(interval.end - minutes * 60_000)
  return latest >= alignUp(interval.start) ? latest : null
}

export const canHost = (interval: Interval, minutes: number): boolean => latestStartIn(interval, minutes) !== null

/** Free intervals as startable runs: the start moves to the first grid point; runs with no grid start are dropped. */
export function alignedRuns(intervals: readonly Interval[]): Interval[] {
  const runs: Interval[] = []
  for (const interval of intervals) {
    const start = alignUp(interval.start)
    if (start < interval.end) runs.push({ start, end: interval.end })
  }
  return runs
}
