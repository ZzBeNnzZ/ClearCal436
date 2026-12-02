import type { AppSnapshot, Id } from '../../model/types'
import { buildContext } from '../context'
import { analyzeCandidate, scoreTier } from '../scoring'
import type { GeneratedCandidate, ScheduleMode, ScoredCandidate, SchedulingContext, TaskAllocation } from '../types'

/** Builds candidates by hand so scoring and ranking can be checked against numbers worked out on paper. */
export function ctxOf(s: AppSnapshot, now: Date, mode: ScheduleMode = 'keep', taskIds?: readonly Id[]): SchedulingContext {
  const r = buildContext(s, now, taskIds ? { mode, taskIds } : { mode })
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.value
}

export interface SynthSpec {
  /** New sessions per task as [start, end] ISO instants. */
  [taskId: string]: { blocks?: [string, string][]; retained?: Id[] } | undefined
}

let counter = 0
export function synth(ctx: SchedulingContext, spec: SynthSpec, over: Partial<GeneratedCandidate> = {}): GeneratedCandidate {
  const allocations: TaskAllocation[] = ctx.tasks.map((t) => {
    const mine = spec[t.task.id] ?? {}
    const newBlocks = (mine.blocks ?? []).map(([start, end]) => ({ start, end }))
    const retained = mine.retained ?? []
    const retainedMinutes = ctx.movableBlocks.filter((b) => retained.includes(b.id)).reduce((sum, b) => sum + (Date.parse(b.end) - Date.parse(b.start)) / 60_000, 0)
    const placed = newBlocks.reduce((sum, b) => sum + (Date.parse(b.end) - Date.parse(b.start)) / 60_000, 0) + retainedMinutes
    const target = ctx.mode === 'reorganize' ? t.targetMinutes : t.needMinutes
    const unscheduled = Math.max(0, target - placed)
    return {
      taskId: t.task.id,
      status: unscheduled === 0 ? 'complete' : placed > 0 ? 'partial' : 'none',
      newBlocks,
      retainedBlockIds: retained,
      pinnedBlockIds: [],
      targetMinutes: target,
      placedMinutes: placed,
      unscheduledMinutes: unscheduled,
      legacyConflict: false,
      bufferRelaxed: false,
    }
  })
  counter += 1
  const id = over.id ?? `syn-${String(counter)}`
  const outstanding = ctx.excluded.some((e) => e.reason === 'deadline-passed' || e.reason === 'not-selected')
  return {
    id,
    signature: id,
    strategy: 'early',
    ordering: 'tightest-first',
    mode: ctx.mode,
    complete: allocations.every((a) => a.status === 'complete'),
    validated: false,
    allocations,
    unscheduledTaskIds: allocations.filter((a) => a.status !== 'complete').map((a) => a.taskId),
    decisionOrder: ctx.tasks.map((t) => t.task.id),
    coversAllOutstanding: !outstanding,
    ...over,
  }
}

export function scoreAll(ctx: SchedulingContext, candidates: GeneratedCandidate[], outstanding = 0): ScoredCandidate[] {
  return scoreTier(candidates.map((c) => analyzeCandidate(ctx, c, outstanding)), ctx.mode)
}
