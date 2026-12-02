import type { Interval } from '../time/intervals'
import { SCHEDULING } from './constants'
import type { OrderingId, StrategyId } from './types'

/**
 * Construction bias only: how a strategy ORDERS candidate sessions and placements while the search builds a schedule.
 * Final scoring, ranking and selection are a separate step (Step 4), so these keys are never used to rank candidates.
 */
export const KEEP_STRATEGIES: readonly StrategyId[] = ['early', 'balanced', 'compact', 'breathing']
export const REORGANIZE_STRATEGIES: readonly StrategyId[] = ['least-changes', ...KEEP_STRATEGIES]
export const ORDERINGS: readonly OrderingId[] = ['tightest-first', 'deadline-first']

/** Which local day an instant belongs to; days are the horizon's local midnights. */
export interface DayIndex {
  starts: readonly number[]
  of(ms: number): number
}

export function makeDayIndex(starts: readonly number[]): DayIndex {
  return {
    starts,
    of(ms) {
      let lo = 0
      let hi = starts.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if ((starts[mid] as number) <= ms) lo = mid
        else hi = mid - 1
      }
      return lo
    },
  }
}

export function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

const MS = 60_000
const capMinutes = SCHEDULING.scoring.softDailyCapMinutes

/** Preference order of start times for one session. Lower sorts first. */
export function sessionStartKey(strategy: StrategyId, start: number, lengthMinutes: number, dayMinutes: readonly number[], days: DayIndex): number[] {
  if (strategy === 'balanced') return [dayMinutes[days.of(start)] ?? 0, start]
  if (strategy === 'breathing') return [Math.max(0, (dayMinutes[days.of(start)] ?? 0) + lengthMinutes - capMinutes), start]
  return [start]
}

/** Preference order of whole placements of one task. Lower sorts first. */
export function placementKey(
  strategy: StrategyId,
  blocks: readonly Interval[],
  dayMinutes: readonly number[],
  days: DayIndex,
  extra: { bufferRelaxed: boolean; originalStarts: readonly number[] },
): number[] {
  const lastEnd = blocks.reduce((m, b) => Math.max(m, b.end), 0)
  const added = new Map<number, number>()
  for (const b of blocks) {
    const d = days.of(b.start)
    added.set(d, (added.get(d) ?? 0) + (b.end - b.start) / MS)
  }
  let maxLoad = 0
  let overload = 0
  for (const [d, minutes] of added) {
    const load = (dayMinutes[d] ?? 0) + minutes
    maxLoad = Math.max(maxLoad, load)
    overload += Math.max(0, load - capMinutes)
  }
  switch (strategy) {
    case 'compact':
      return [blocks.length, lastEnd]
    case 'balanced':
      return [maxLoad, -added.size, lastEnd]
    case 'breathing':
      return [extra.bufferRelaxed ? 1 : 0, overload, lastEnd]
    case 'least-changes': {
      const displacement = blocks.reduce((sum, b) => sum + Math.min(...extra.originalStarts.map((o) => Math.abs(b.start - o)), 0), 0)
      return [displacement, lastEnd]
    }
    default:
      return [lastEnd, blocks.length]
  }
}
