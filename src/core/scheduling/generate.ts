import type { AppSnapshot, ISOInstant, TaskBlock } from '../model/types'
import { err, ok, type Result } from '../services/result'
import { subtractIntervals, type Interval } from '../time/intervals'
import { buildContext } from './context'
import { buildDays } from './days'
import { SCHEDULING } from './constants'
import { cyrb53 } from './fingerprint'
import { classifyMovableBlocks, type LegacyClassification } from './legacy'
import { expandIntervals } from './occupancy'
import type { PlacementOption, SearchEnv, SearchState, TaskRuntime } from './placements'
import { analyzeFeasibility } from './relax'
import { runSearch, type Leaf } from './search'
import { sessionPlans } from './sessions'
import { KEEP_STRATEGIES, ORDERINGS, REORGANIZE_STRATEGIES, type DayIndex } from './strategies'
import type {
  ContextError,
  ExcludedTask,
  FeasibilityAnalysis,
  GeneratedCandidate,
  GenerationOptions,
  GenerationResult,
  ProposedBlock,
  RunStats,
  ScheduleRequest,
  SchedulingContext,
  TaskAllocation,
} from './types'

const MS = 60_000
const PRIORITY_RANK = { high: 0, medium: 1, low: 2, unlisted: 3 } as const

const iso = (ms: number): ISOInstant => new Date(ms).toISOString()
const spanOf = (b: TaskBlock): Interval => ({ start: Date.parse(b.start), end: Date.parse(b.end) })
const minutesOfBlocks = (blocks: readonly TaskBlock[]) => blocks.reduce((t, b) => t + (Date.parse(b.end) - Date.parse(b.start)) / MS, 0)

function buildRuntimes(ctx: SchedulingContext, legacy: LegacyClassification, days: DayIndex): TaskRuntime[] {
  const pinnedMerged = legacy.pinnedIntervals
  return ctx.tasks.map((t, index) => {
    const id = t.task.id
    const originals = [...(legacy.valid.get(id) ?? [])].sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || (a.id < b.id ? -1 : 1))
    const pinned = legacy.pinned.filter((p) => p.block.taskId === id)
    const pinnedMinutes = minutesOfBlocks(pinned.map((p) => p.block))
    const originalsMinutes = minutesOfBlocks(originals)
    const needPrime = Math.max(0, t.needMinutes - pinnedMinutes)
    const targetPrime = ctx.mode === 'reorganize' ? Math.max(needPrime, originalsMinutes) : needPrime
    const usable = pinnedMerged.length > 0 ? subtractIntervals(t.usable, pinnedMerged) : t.usable
    const exceptionAllowed = needPrime < t.minSession
    const searchable =
      targetPrime <= 0 ||
      sessionPlans({ need: targetPrime, min: t.minSession, ...(t.maxSession === undefined ? {} : { max: t.maxSession }), allowSplit: t.task.allowSplit, exceptionAllowed }).length > 0
    const dayCount = new Set(usable.map((u) => days.of(u.start))).size
    const rt: TaskRuntime = {
      index,
      id,
      eligible: t,
      usable,
      usableMs: usable.reduce((total, u) => total + (u.end - u.start), 0),
      needPrime,
      targetPrime,
      originals,
      originalIntervals: originals.map(spanOf),
      originalsMinutes,
      pinnedMinutes,
      pinnedIds: pinned.map((p) => p.block.id).sort(),
      min: t.minSession,
      max: t.maxSession,
      allowSplit: t.task.allowSplit,
      exceptionAllowed,
      searchable,
      orderingWeight: SCHEDULING.orderingWeight[t.task.priority],
      deadline: Date.parse(t.task.deadline),
      priorityRank: PRIORITY_RANK[t.task.priority],
      daysAvailable: Math.max(1, dayCount),
    }
    return rt
  })
}

function allocationsOf(runtimes: readonly TaskRuntime[], leaf: Leaf, mode: SchedulingContext['mode']): TaskAllocation[] {
  return runtimes.map((rt) => {
    const option = leaf.options[rt.index] as PlacementOption
    const placed = option.placedMinutes
    const unscheduled = Math.max(0, rt.targetPrime - placed)
    const newBlocks: ProposedBlock[] = option.newBlocks.map((b) => ({ start: iso(b.start), end: iso(b.end) }))
    return {
      taskId: rt.id,
      status: unscheduled === 0 ? 'complete' : placed > 0 ? 'partial' : 'none',
      newBlocks,
      retainedBlockIds: option.kind === 'retain' ? rt.originals.map((b) => b.id) : [],
      pinnedBlockIds: mode === 'reorganize' ? rt.pinnedIds : [],
      targetMinutes: rt.targetPrime,
      placedMinutes: placed,
      unscheduledMinutes: unscheduled,
      legacyConflict: mode === 'reorganize' && rt.pinnedIds.length > 0,
      bufferRelaxed: option.bufferRelaxed,
    }
  })
}

/**
 * Expired tasks and tasks left out of the request still have work to do. A candidate covering the eligible tasks must
 * not look like it covers them. Without a snapshot every such task counts, which is the cautious reading.
 */
export function outstandingExcluded(excluded: readonly ExcludedTask[], s?: AppSnapshot): ExcludedTask[] {
  return excluded.filter((e) => {
    if (e.reason !== 'deadline-passed' && e.reason !== 'not-selected') return false
    if (!s) return true
    const task = s.flexibleTasks.find((t) => t.id === e.taskId)
    if (!task || task.completedAt !== undefined) return false
    if (e.reason === 'deadline-passed') return true
    return task.durationMinutes - minutesOfBlocks(s.taskBlocks.filter((b) => b.taskId === task.id)) > 0
  })
}

/**
 * Bounded, deterministic candidate generation (ADR-069). Several strategies and two task orderings each run an
 * iterative limited-discrepancy search; budgets are node counts. Candidates are raw and unscored: nothing here ranks
 * them, proves feasibility, or validates them, so `claims.feasibleFound` is always false.
 */
export function generateCandidates(ctx: SchedulingContext, analysis: FeasibilityAnalysis, options: GenerationOptions = {}, snapshot?: AppSnapshot): GenerationResult {
  const limits = { ...SCHEDULING.limits, ...options.limits }
  const reorganize = ctx.mode === 'reorganize'
  const strategies = options.strategies ?? (reorganize ? REORGANIZE_STRATEGIES : KEEP_STRATEGIES)
  const orderings = options.orderings ?? ORDERINGS
  const legacy: LegacyClassification = reorganize ? classifyMovableBlocks(ctx) : { valid: new Map(), pinned: [], pinnedIntervals: [] }
  const days = buildDays(ctx).index
  const runtimes = buildRuntimes(ctx, legacy, days)
  const outstanding = outstandingExcluded(ctx.excluded, snapshot)

  const result: GenerationResult = {
    mode: ctx.mode,
    kind: 'none-found',
    candidates: [],
    analysis,
    excluded: ctx.excluded,
    outstandingNotCovered: outstanding,
    pinned: legacy.pinned.map((p) => ({ taskId: p.block.taskId, blockId: p.block.id, reason: p.reason })),
    baselineRetained: false,
    beyondHorizonTaskIds: ctx.tasks.filter((t) => t.beyondHorizon).map((t) => t.task.id),
    horizon: { end: ctx.horizon.end, capped: ctx.horizon.capped },
    claims: { feasibleFound: false, infeasibleProven: analysis.status === 'infeasible-proven' },
    search: { nodes: 0, limitReached: false, globalLimitReached: false, exhaustedWithinBounds: true, runs: [], candidatesComplete: 0, candidatesPartial: 0, duplicatesDropped: 0, conservationRejected: 0, leavesTruncated: 0 },
  }
  if (runtimes.length === 0) {
    result.kind = 'nothing-to-schedule'
    return result
  }

  const paddedBusy = strategies.includes('breathing') ? expandIntervals([...ctx.busy, ...legacy.pinnedIntervals], SCHEDULING.scoring.bufferMinutes * MS) : null
  const maxLevel = Math.max(0, Math.min(limits.maxDiscrepancy, runtimes.length <= SCHEDULING.limits.discrepancy2TaskLimit ? 2 : 1))
  const initial: SearchState = {
    occupied: [],
    dayMinutes: days.starts.map(() => 0),
    freeMs: runtimes.map((rt) => rt.usableMs),
    options: runtimes.map(() => null),
    order: [],
  }

  const seen = new Set<string>()
  const found: GeneratedCandidate[] = []
  let globalLeft = limits.nodesGlobal
  const planned = strategies.flatMap((strategy) => orderings.map((ordering) => ({ strategy, ordering }))).slice(0, limits.maxRuns)
  for (const { strategy, ordering } of planned) {
    if (globalLeft <= 0) {
      result.search.globalLimitReached = true
      result.search.limitReached = true
      result.search.exhaustedWithinBounds = false
      break
    }
    const cap = Math.min(limits.nodesPerRun, globalLeft)
    const env: SearchEnv = { mode: ctx.mode, strategy, days, paddedBusy, branch: limits.branch }
    const run = runSearch({ runtimes, env, ordering, analysisInfeasible: analysis.status === 'infeasible-proven', maxLevel, nodeCap: cap, leavesPerRun: limits.leavesPerRun }, initial)
    if (run.limitReached && globalLeft <= limits.nodesPerRun) result.search.globalLimitReached = true
    globalLeft -= run.nodes
    const stats: RunStats = {
      strategy,
      ordering,
      nodes: run.nodes,
      levelsCompleted: run.levelsCompleted,
      limitReached: run.limitReached,
      complete: run.leaves.filter((l) => l.complete).length,
      partial: run.leaves.filter((l) => !l.complete).length,
    }
    result.search.runs.push(stats)
    result.search.nodes += run.nodes
    result.search.limitReached ||= run.limitReached
    result.search.exhaustedWithinBounds &&= !run.limitReached
    result.search.duplicatesDropped += run.duplicatesDropped
    result.search.conservationRejected += run.conservationRejected
    result.search.leavesTruncated += run.leavesTruncated
    for (const leaf of run.leaves) {
      if (seen.has(leaf.signature)) {
        result.search.duplicatesDropped += 1
        continue
      }
      seen.add(leaf.signature)
      const allocations = allocationsOf(runtimes, leaf, ctx.mode)
      found.push({
        id: `cand-${cyrb53(leaf.signature)}`,
        signature: leaf.signature,
        strategy,
        ordering,
        mode: ctx.mode,
        complete: leaf.complete,
        validated: false,
        allocations,
        unscheduledTaskIds: allocations.filter((a) => a.status !== 'complete').map((a) => a.taskId),
        decisionOrder: leaf.order.map((i) => (runtimes[i] as TaskRuntime).id),
        coversAllOutstanding: outstanding.length === 0,
      })
    }
  }

  // The approved precedence: a complete candidate comes before a partial one. Within each group, discovery order.
  result.candidates = [...found.filter((c) => c.complete), ...found.filter((c) => !c.complete)]
  result.search.candidatesComplete = found.filter((c) => c.complete).length
  result.search.candidatesPartial = found.length - result.search.candidatesComplete

  if (result.candidates.length > 0) result.kind = 'candidates'
  else if (reorganize) {
    // Nothing better than where everything already is: the original schedule stays, and that is reported.
    result.baselineRetained = true
    result.kind = runtimes.every((rt) => rt.originalsMinutes >= rt.targetPrime) ? 'nothing-to-schedule' : 'no-valid-reorganization'
  }
  return result
}

export function generateCandidatesFor(s: AppSnapshot, now: Date, request: ScheduleRequest, options: GenerationOptions = {}): Result<GenerationResult, ContextError> {
  const built = buildContext(s, now, request, options.maxOccurrences === undefined ? {} : { maxOccurrences: options.maxOccurrences })
  if (!built.ok) return err(built.error)
  const ctx = built.value
  return ok(generateCandidates(ctx, analyzeFeasibility(ctx), options, s))
}

