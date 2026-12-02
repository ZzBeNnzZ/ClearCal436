import type { Id, Priority } from '../model/types'
import type { Interval } from '../time/intervals'
import { canonicalForm, type CanonicalForm } from './canonical'
import { SCHEDULING } from './constants'
import { buildDays, type Days } from './days'
import { overlapMs } from './occupancy'
import type { CandidateMetrics, DayLoad, GeneratedCandidate, RawScores, ScheduleMode, ScoreComponents, ScoredCandidate, SchedulingContext, TaskCompletion } from './types'

/**
 * Scoring (ADR-072, ADR-073). Everything here reads a candidate and the context and nothing else: it never validates,
 * never rejects, and never claims feasibility. A candidate with a rule violation is scored like any other; the
 * independent validator (a later step) decides validity before selection.
 *
 * Approved raw formulas (all lower is better), with `now` = the clock rounded up to the grid:
 *  - early         = mean over scheduled tasks of clamp((last end - now) / (deadline - now), 0, 1)
 *  - fragmentation = sum over tasks of (sessions - 1) + 0.1 x distinct days used
 *  - balance       = population standard deviation of daily task minutes over the days that offer usable time
 *  - breathing     = blocks with another block or busy time closer than 15 minutes + 2 x hours above 6 h on a day
 *  - change        = existing blocks not kept + displacement hours / 168 (Reorganize only)
 * Each raw value is scaled to 0..1 across the candidates being compared (min-max; equal values give 0) and combined with
 * the centralized weights into a composite. The composite orders candidates of the same completeness and coverage.
 */
export interface Analyzed {
  candidate: GeneratedCandidate
  form: CanonicalForm
  metrics: CandidateMetrics
}

interface Shared {
  days: Days
  /** Day indexes that offer usable time to some eligible task. */
  working: number[]
}
const sharedCache = new WeakMap<SchedulingContext, Shared>()

function sharedFor(ctx: SchedulingContext): Shared {
  const cached = sharedCache.get(ctx)
  if (cached) return cached
  const days = buildDays(ctx)
  const working = new Set<number>()
  for (const t of ctx.tasks) {
    for (const u of t.usable) {
      const last = days.index.of(Math.max(u.start, u.end - 1))
      for (let d = days.index.of(u.start); d <= last; d++) working.add(d)
    }
  }
  const shared = { days, working: [...working].sort((a, b) => a - b) }
  sharedCache.set(ctx, shared)
  return shared
}

const HOUR = 3_600_000
const MIN = 60_000
const emptyByPriority = (): Record<Priority, number> => ({ high: 0, medium: 0, low: 0, unlisted: 0 })

export function analyzeCandidate(ctx: SchedulingContext, candidate: GeneratedCandidate, outstandingExcluded: number): Analyzed {
  const form = canonicalForm(ctx, candidate)
  const { days, working } = sharedFor(ctx)
  const taskOf = new Map(ctx.tasks.map((t) => [t.task.id, t]))

  let scheduled = 0
  let unscheduled = 0
  let fully = 0
  let weighted = 0
  let proposed = 0
  const byPriority = emptyByPriority()
  for (const a of candidate.allocations) {
    const priority = taskOf.get(a.taskId)?.task.priority ?? 'unlisted'
    scheduled += a.placedMinutes
    unscheduled += a.unscheduledMinutes
    byPriority[priority] += a.unscheduledMinutes
    weighted += SCHEDULING.coverageWeight[priority] * a.unscheduledMinutes
    proposed += a.newBlocks.length
    if (a.status === 'complete') fully += 1
  }

  // Final sessions, their days and the daily load.
  const all: { id: Id; span: Interval }[] = []
  const dayMinutes = new Map<number, number>()
  for (const [id, spans] of form.spans) {
    for (const span of spans) {
      all.push({ id, span })
      const d = days.index.of(span.start)
      dayMinutes.set(d, (dayMinutes.get(d) ?? 0) + (span.end - span.start) / MIN)
    }
  }
  const usedDays = [...dayMinutes.keys()].sort((a, b) => a - b)
  const dailyLoad: DayLoad[] = usedDays.map((d) => ({ date: days.dates[d] ?? '', minutes: dayMinutes.get(d) ?? 0 }))

  // Completion times relative to deadlines.
  const completion: TaskCompletion[] = candidate.allocations.map((a) => {
    const task = taskOf.get(a.taskId)
    const deadline = task?.task.deadline ?? ''
    const spans = form.spans.get(a.taskId) ?? []
    const last = spans.at(-1)
    return {
      taskId: a.taskId,
      completesAt: last ? new Date(last.end).toISOString() : null,
      deadline,
      marginMinutes: last && deadline ? (Date.parse(deadline) - last.end) / MIN : null,
      status: a.status,
    }
  })

  // Raw formulas.
  const early = (() => {
    const values: number[] = []
    for (const a of candidate.allocations) {
      const task = taskOf.get(a.taskId)
      const last = form.spans.get(a.taskId)?.at(-1)
      if (!task || !last) continue
      const den = Date.parse(task.task.deadline) - ctx.nowRounded
      values.push(den > 0 ? Math.min(1, Math.max(0, (last.end - ctx.nowRounded) / den)) : 1)
    }
    return values.length === 0 ? 0 : values.reduce((x, y) => x + y, 0) / values.length
  })()

  let extraSessions = 0
  for (const count of form.sessions.values()) extraSessions += Math.max(0, count - 1)
  const fragmentation = extraSessions + SCHEDULING.scoring.fragmentationDayWeight * usedDays.length

  const balance = (() => {
    const set = new Set([...working, ...usedDays])
    if (set.size === 0) return 0
    const loads = [...set].map((d) => dayMinutes.get(d) ?? 0)
    const mean = loads.reduce((x, y) => x + y, 0) / loads.length
    return Math.sqrt(loads.reduce((x, y) => x + (y - mean) ** 2, 0) / loads.length)
  })()

  const breathing = (() => {
    const buffer = SCHEDULING.scoring.bufferMinutes * MIN
    let touching = 0
    all.forEach((block, i) => {
      const near = overlapMs(ctx.busy, { start: block.span.start - buffer, end: block.span.end + buffer }) > 0 || all.some((other, j) => j !== i && other.span.start < block.span.end + buffer && other.span.end > block.span.start - buffer)
      if (near) touching += 1
    })
    let overload = 0
    for (const minutes of dayMinutes.values()) overload += Math.max(0, minutes - SCHEDULING.scoring.softDailyCapMinutes) / 60
    return touching + SCHEDULING.scoring.overloadWeight * overload
  })()

  // Existing blocks and preserved allocation.
  const existing = { kept: 0, moved: 0, replaced: 0, flagged: 0 }
  let preserved = 0
  let displacementMs = 0
  let notKept = 0
  const movableById = new Map(ctx.movableBlocks.map((b) => [b.id, b]))
  for (const t of ctx.tasks) {
    const a = candidate.allocations.find((x) => x.taskId === t.task.id)
    preserved += t.preservedMinutes
    if (!a) continue
    for (const id of a.retainedBlockIds) preserved += blockMinutes(movableById.get(id))
    for (const id of a.pinnedBlockIds) preserved += blockMinutes(movableById.get(id))
    existing.flagged += a.pinnedBlockIds.length
    const pinned = new Set(a.pinnedBlockIds)
    const originals = t.movableBlocks.filter((b) => !pinned.has(b.id))
    if (originals.length === 0) continue
    const kept = a.retainedBlockIds.length
    const gone = Math.max(0, originals.length - kept)
    const moved = Math.min(gone, a.newBlocks.length)
    existing.kept += kept
    existing.moved += moved
    existing.replaced += gone - moved
    notKept += gone
    const starts = originals.map((b) => Date.parse(b.start))
    for (const b of a.newBlocks) {
      const start = Date.parse(b.start)
      displacementMs += Math.min(...starts.map((o) => Math.abs(start - o)))
    }
  }
  const displacementHours = displacementMs / HOUR
  const change = ctx.mode === 'reorganize' ? notKept + displacementHours / SCHEDULING.scoring.displacementHoursDivisor : null

  const raw: RawScores = { early, fragmentation, balance, breathing, change }
  const metrics: CandidateMetrics = {
    scheduledMinutes: scheduled,
    unscheduledMinutes: unscheduled,
    eligibleTasks: candidate.allocations.length,
    fullyAccommodatedTasks: fully,
    unscheduledByPriority: byPriority,
    weightedUnscheduledMinutes: weighted,
    proposedSessions: proposed,
    totalSessions: [...form.sessions.values()].reduce((x, y) => x + y, 0),
    workingDaysUsed: usedDays.length,
    dailyLoad,
    completion,
    preservedMinutes: preserved,
    existingBlocks: existing,
    displacementHours,
    outstandingExcludedTasks: outstandingExcluded,
    accommodatesAllOutstanding: candidate.complete && outstandingExcluded === 0,
    raw,
  }
  return { candidate, form, metrics }
}

function blockMinutes(block: { start: string; end: string } | undefined): number {
  return block ? (Date.parse(block.end) - Date.parse(block.start)) / MIN : 0
}

function scale(values: readonly number[]): (v: number) => number {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  return hi - lo < 1e-12 ? () => 0 : (v) => (v - lo) / (hi - lo)
}

/** Normalize and combine the candidates of one tier (complete or partial). */
export function scoreTier(items: readonly Analyzed[], mode: ScheduleMode): ScoredCandidate[] {
  const early = scale(items.map((i) => i.metrics.raw.early))
  const fragmentation = scale(items.map((i) => i.metrics.raw.fragmentation))
  const balance = scale(items.map((i) => i.metrics.raw.balance))
  const breathing = scale(items.map((i) => i.metrics.raw.breathing))
  const change = scale(items.map((i) => i.metrics.raw.change ?? 0))
  return items.map((item) => {
    const raw = item.metrics.raw
    const components: ScoreComponents = {
      early: early(raw.early),
      fragmentation: fragmentation(raw.fragmentation),
      balance: balance(raw.balance),
      breathing: breathing(raw.breathing),
      change: mode === 'reorganize' ? change(raw.change ?? 0) : null,
    }
    const composite =
      mode === 'reorganize'
        ? (() => {
            const w = SCHEDULING.scoring.compositeWeightsReorganize
            return w.early * components.early + w.fragmentation * components.fragmentation + w.balance * components.balance + w.breathingRoom * components.breathing + w.change * (components.change ?? 0)
          })()
        : (() => {
            const w = SCHEDULING.scoring.compositeWeights
            return w.early * components.early + w.fragmentation * components.fragmentation + w.balance * components.balance + w.breathingRoom * components.breathing
          })()
    return { candidate: item.candidate, signature: item.form.signature, metrics: item.metrics, components, composite, tier: item.candidate.complete ? 'complete' : 'partial' }
  })
}
