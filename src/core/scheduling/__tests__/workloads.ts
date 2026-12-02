import { at, baseSnapshot, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import { mulberry32, pick, randInt } from '../../../test/prng'
import type { AppSnapshot, FixedEvent, FlexibleTask, TaskBlock, TimeWindow } from '../../model/types'
import { addDaysToLocalDate } from '../../time/dates'
import { generateCandidatesFor } from '../generate'
import type { ScheduleRequest } from '../types'

/** Deterministic workloads for the scheduling benchmarks and the always-on budget test. Tuesday 1 Dec 2026, 09:00 in Chicago. */
export type WorkloadKind = 'realistic' | 'tight' | 'adversarial' | 'reorganize' | 'overloaded'
export const WORKLOAD_DAY = '2026-12-01'
const WEEKDAYS = [1, 2, 3, 4, 5]
const ALL = [0, 1, 2, 3, 4, 5, 6]
const window = (days: number[], start: string, end: string): TimeWindow => ({ daysOfWeek: days, startTime: start, endTime: end })

export interface Workload {
  snapshot: AppSnapshot
  request: ScheduleRequest
  description: string
}

function events(rng: () => number, days: number, perDay: number, longest: number): FixedEvent[] {
  const out: FixedEvent[] = [
    makeEvent('standup', { start: at(WORKLOAD_DAY, '09:30'), end: at(WORKLOAD_DAY, '10:00'), recurrence: { frequency: 'weekly', interval: 1, weekdays: WEEKDAYS } }),
    makeEvent('lunch', { start: at(WORKLOAD_DAY, '12:00'), end: at(WORKLOAD_DAY, '13:00'), recurrence: { frequency: 'daily', interval: 1 } }),
  ]
  for (let d = 0; d < days; d++) {
    const date = addDaysToLocalDate(WORKLOAD_DAY, d)
    for (let k = 0; k < perDay; k++) {
      const startHour = randInt(rng, 8, 17)
      const length = pick(rng, [60, 90, 120].filter((m) => m <= longest))
      const start = startHour * 60 + pick(rng, [0, 15, 30, 45])
      const end = Math.min(start + length, 21 * 60)
      const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      out.push(makeEvent(`m-${String(d)}-${String(k)}`, { start: at(date, hhmm(start)), end: at(date, hhmm(end)) }))
    }
  }
  return out
}

function tasks(rng: () => number, n: number, days: number, kind: WorkloadKind): FlexibleTask[] {
  const durations = kind === 'adversarial' || kind === 'overloaded' ? [60, 90, 120, 180, 240, 300] : kind === 'tight' ? [60, 90, 120, 180] : [30, 45, 60, 90, 120, 180, 240]
  return Array.from({ length: n }, (_, i) => {
    const deadlineDay = (kind === 'adversarial' || kind === 'tight') && rng() < 0.5 ? randInt(rng, 1, Math.min(3, days)) : randInt(rng, Math.min(2, days), days)
    const narrow = kind === 'adversarial' || kind === 'overloaded' || kind === 'tight' ? rng() < 0.7 : rng() < 0.4
    const windows = narrow ? [window(kind === 'realistic' || kind === 'reorganize' ? WEEKDAYS : ALL, '09:00', '12:00'), window(kind === 'realistic' || kind === 'reorganize' ? WEEKDAYS : ALL, '13:00', '17:00')] : undefined
    const split = rng() < (kind === 'adversarial' || kind === 'overloaded' ? 0.4 : 0.6)
    const duration = pick(rng, durations) * (kind === 'overloaded' ? 1.5 : 1)
    return makeTask(`t${String(i).padStart(2, '0')}`, {
      durationMinutes: Math.round(duration / 15) * 15,
      allowSplit: split,
      priority: pick(rng, ['high', 'medium', 'low', 'unlisted'] as const),
      deadline: at(addDaysToLocalDate(WORKLOAD_DAY, deadlineDay), '17:00'),
      ...(windows ? { preferredWindows: windows } : {}),
      ...(split && rng() < 0.3 ? { minSessionMinutes: 45, maxSessionMinutes: 150 } : {}),
    })
  })
}

export function buildWorkload(kind: WorkloadKind, n: number, seed = 1): Workload {
  const rng = mulberry32(seed * 1_000_003 + n * 17)
  const dense = kind === 'adversarial' || kind === 'overloaded'
  const days = kind === 'tight' ? Math.max(3, Math.ceil(n / 2.5)) : dense ? Math.max(3, Math.ceil(n / 4)) : n <= 10 ? 7 : Math.max(14, Math.ceil(n / 3))
  const list = tasks(rng, n, days, kind)
  const snapshot = withItems(baseSnapshot(), { tasks: list, events: events(rng, days, dense ? 4 : kind === 'tight' ? 2 : 1, dense ? 120 : 90) })
  if (kind !== 'reorganize') {
    return { snapshot, request: { mode: 'keep' }, description: `${kind}: ${String(n)} tasks over ${String(days)} days` }
  }
  // Existing allocations: take a generated Keep arrangement and keep its blocks for every other task.
  const keep = generateCandidatesFor(snapshot, new Date(at(WORKLOAD_DAY, '09:00')), { mode: 'keep' })
  const blocks: TaskBlock[] = []
  if (keep.ok) {
    const best = keep.value.candidates[0]
    best?.allocations.forEach((a, index) => {
      if (index % 2 === 0) a.newBlocks.forEach((b, k) => blocks.push(makeBlock(`blk-${a.taskId}-${String(k)}`, a.taskId, b.start, b.end)))
    })
  }
  return { snapshot: withItems(snapshot, { blocks }), request: { mode: 'reorganize' }, description: `reorganize: ${String(n)} tasks, ${String(blocks.length)} existing blocks, over ${String(days)} days` }
}

export const WORKLOAD_NOW = new Date(at(WORKLOAD_DAY, '09:00'))
