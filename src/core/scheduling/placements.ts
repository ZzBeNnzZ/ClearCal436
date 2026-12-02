import type { Id, TaskBlock } from '../model/types'
import { subtractIntervals, type Interval } from '../time/intervals'
import { SCHEDULING } from './constants'
import { alignUp, latestStartIn } from './grid'
import { expandIntervals, overlapsAny } from './occupancy'
import { sessionPlans } from './sessions'
import { compareKeys, placementKey, sessionStartKey, type DayIndex } from './strategies'
import type { EligibleTask, ScheduleMode, StrategyId } from './types'

const MS = 60_000

/** Everything the search needs to know about one task, derived once per generation. */
export interface TaskRuntime {
  index: number
  id: Id
  eligible: EligibleTask
  /** Usable time without the pinned legacy blocks. */
  usable: Interval[]
  usableMs: number
  needPrime: number
  targetPrime: number
  originals: TaskBlock[]
  originalIntervals: Interval[]
  originalsMinutes: number
  pinnedMinutes: number
  pinnedIds: Id[]
  min: number
  max: number | undefined
  allowSplit: boolean
  exceptionAllowed: boolean
  /** At least one whole-minute session distribution exists for the target. Otherwise no session bound can be met and nothing is placed. */
  searchable: boolean
  orderingWeight: number
  deadline: number
  priorityRank: number
  daysAvailable: number
  paddedUsable?: Interval[]
}

export interface PlacementOption {
  kind: 'place' | 'retain' | 'partial' | 'skip'
  newBlocks: Interval[]
  retainedIds: Id[]
  /** New plus retained minutes. */
  placedMinutes: number
  bufferRelaxed: boolean
}

export interface SearchState {
  occupied: Interval[]
  dayMinutes: readonly number[]
  freeMs: readonly number[]
  options: readonly (PlacementOption | null)[]
  order: readonly number[]
}

export interface SearchEnv {
  mode: ScheduleMode
  strategy: StrategyId
  days: DayIndex
  paddedBusy: Interval[] | null
  branch: number
}

const minutesOf = (list: readonly Interval[]) => list.reduce((t, i) => t + (i.end - i.start) / MS, 0)
const signatureOf = (blocks: readonly Interval[]) => blocks.map((b) => `${String(b.start)}-${String(b.end)}`).join(',')

/** Start times worth trying for a session of `length` minutes: first and last grid point of each run, plus a middle one in long runs. */
function candidateStarts(free: readonly Interval[], length: number, after: number, strategy: StrategyId, state: SearchState, env: SearchEnv, limit: number): number[] {
  const lengthMs = length * MS
  const found: { start: number; key: number[] }[] = []
  const scanAll = strategy === 'balanced' || strategy === 'breathing'
  for (const run of free) {
    if (run.end <= after) continue
    const lo = alignUp(Math.max(run.start, after + 1))
    const hi = latestStartIn({ start: lo, end: run.end }, length)
    if (hi === null || hi < lo) continue
    const starts = new Set([lo, hi])
    if (hi - lo > 4 * lengthMs) starts.add(alignUp(lo + Math.floor((hi - lo) / 2)))
    for (const start of starts) found.push({ start, key: sessionStartKey(strategy, start, length, state.dayMinutes, env.days) })
    if (!scanAll && found.length >= limit * 2) break
  }
  found.sort((a, b) => compareKeys(a.key, b.key))
  return found.slice(0, limit).map((f) => f.start)
}

/** Assign chronological sessions to free runs. Returns at most two assignments, within the evaluation budget. */
function assignPlan(plan: readonly number[], free: readonly Interval[], strategy: StrategyId, state: SearchState, env: SearchEnv, budget: { left: number }): Interval[][] {
  const out: Interval[][] = []
  const chosen: Interval[] = []
  const visit = (i: number, prevEnd: number): void => {
    if (out.length >= 2 || budget.left <= 0) return
    if (i === plan.length) {
      out.push([...chosen])
      return
    }
    const length = plan[i] as number
    // Sessions already chosen in this arrangement count toward the day load, so balanced and breathing spread them.
    let seenState = state
    if (chosen.length > 0 && (strategy === 'balanced' || strategy === 'breathing')) {
      const dayMinutes = [...state.dayMinutes]
      for (const c of chosen) {
        const d = env.days.of(c.start)
        dayMinutes[d] = (dayMinutes[d] ?? 0) + (c.end - c.start) / MS
      }
      seenState = { ...state, dayMinutes }
    }
    for (const start of candidateStarts(free, length, prevEnd, strategy, seenState, env, i === 0 ? 3 : 2)) {
      if (budget.left <= 0 || out.length >= 2) return
      budget.left -= 1
      const end = start + length * MS
      chosen.push({ start, end })
      visit(i + 1, end)
      chosen.pop()
    }
  }
  visit(0, -Infinity)
  return out
}

function freeFor(rt: TaskRuntime, state: SearchState, env: SearchEnv, padded: boolean): Interval[] {
  if (!padded) return subtractIntervals(rt.usable, state.occupied)
  if (!env.paddedBusy) return []
  rt.paddedUsable ??= subtractIntervals(rt.usable, env.paddedBusy)
  return subtractIntervals(rt.paddedUsable, expandIntervals(state.occupied, SCHEDULING.scoring.bufferMinutes * MS))
}

/** Up to `branch` ranked ways to place `minutes` fresh minutes of the task. */
function freshPlacements(rt: TaskRuntime, minutes: number, state: SearchState, env: SearchEnv): PlacementOption[] {
  if (minutes <= 0) return [{ kind: 'place', newBlocks: [], retainedIds: [], placedMinutes: 0, bufferRelaxed: false }]
  const attempt = (padded: boolean): PlacementOption[] => {
    const free = freeFor(rt, state, env, padded)
    if (free.length === 0) return []
    const runLengths = free.slice(0, 24).map((run) => Math.floor((run.end - alignUp(run.start)) / MS)).filter((m) => m >= rt.min)
    const plans = sessionPlans({
      need: minutes,
      min: rt.min,
      ...(rt.max === undefined ? {} : { max: rt.max }),
      allowSplit: rt.allowSplit,
      exceptionAllowed: rt.exceptionAllowed,
      extraCounts: [Math.min(rt.daysAvailable, 12)],
      runLengths,
    })
    const budget = { left: SCHEDULING.limits.placementsPerTask }
    const results: PlacementOption[] = []
    const seen = new Set<string>()
    for (const plan of plans) {
      if (budget.left <= 0 || results.length >= 6) break
      for (const blocks of assignPlan(plan, free, env.strategy, state, env, budget)) {
        const signature = signatureOf(blocks)
        if (seen.has(signature)) continue
        seen.add(signature)
        results.push({ kind: 'place', newBlocks: blocks, retainedIds: [], placedMinutes: minutes, bufferRelaxed: env.strategy === 'breathing' && !padded })
      }
    }
    return results
  }
  let results = env.strategy === 'breathing' ? attempt(true) : []
  if (results.length === 0) results = attempt(false)
  const originalStarts = rt.originalIntervals.map((i) => i.start)
  const keyed = results.map((r) => ({ r, key: placementKey(env.strategy, r.newBlocks, state.dayMinutes, env.days, { bufferRelaxed: r.bufferRelaxed, originalStarts }) }))
  keyed.sort((a, b) => compareKeys(a.key, b.key) || signatureOf(a.r.newBlocks).localeCompare(signatureOf(b.r.newBlocks)))
  return keyed.slice(0, env.branch).map((k) => k.r)
}

/** The most that can be placed for a splittable task when the whole need does not fit: sessions of at least the minimum. */
function bestPartial(rt: TaskRuntime, minutes: number, state: SearchState, env: SearchEnv): PlacementOption | null {
  if (!rt.allowSplit || !rt.searchable || minutes < rt.min) return null
  const free = freeFor(rt, state, env, false)
  const blocks: Interval[] = []
  let remaining = minutes
  let prevEnd = -Infinity
  for (const run of free) {
    if (remaining <= 0 || blocks.length >= 8) break
    const head = alignUp(Math.max(run.start, prevEnd + 1))
    const available = Math.floor((run.end - head) / MS)
    if (available < rt.min) continue
    const take = Math.min(remaining, available, rt.max ?? Infinity)
    if (take < rt.min) continue
    blocks.push({ start: head, end: head + take * MS })
    remaining -= take
    prevEnd = head + take * MS
  }
  const placed = minutes - remaining
  if (placed <= 0) return null
  return { kind: remaining === 0 ? 'place' : 'partial', newBlocks: blocks, retainedIds: [], placedMinutes: placed, bufferRelaxed: false }
}

/**
 * The ways the search may decide one task, best first. In Keep mode a task is placed fresh. In Reorganize a task that
 * already has movable blocks may be re-placed or have those blocks retained exactly, and never ends below its previous
 * allocation: an empty list means this branch cannot keep that promise and is abandoned.
 */
export function placementOptions(rt: TaskRuntime, state: SearchState, env: SearchEnv, allowSkip: boolean): PlacementOption[] {
  const hasOriginals = rt.originals.length > 0
  const options: PlacementOption[] = []
  const push = (list: PlacementOption[]) => {
    const seen = new Set(options.map((o) => `${o.kind}|${signatureOf(o.newBlocks)}|${o.retainedIds.join(',')}`))
    for (const o of list) {
      const key = `${o.kind}|${signatureOf(o.newBlocks)}|${o.retainedIds.join(',')}`
      if (!seen.has(key)) {
        seen.add(key)
        options.push(o)
      }
    }
  }

  if (!hasOriginals) {
    const full = freshPlacements(rt, rt.targetPrime, state, env)
    push(full)
    if (full.length === 0) {
      const partial = bestPartial(rt, rt.targetPrime, state, env)
      if (partial) push([partial])
      push([skipOption()])
    } else if (allowSkip) push([skipOption()])
    return options
  }

  // Reorganize with movable blocks at valid positions.
  const retainFree = !overlapsAny(state.occupied, { start: Math.min(...rt.originalIntervals.map((i) => i.start)), end: Math.max(...rt.originalIntervals.map((i) => i.end)) }) || rt.originalIntervals.every((i) => !overlapsAny(state.occupied, i))
  const remainder = Math.max(0, rt.needPrime - rt.originalsMinutes)
  const retainedIds = rt.originals.map((b) => b.id)
  const retainOptions: PlacementOption[] = []
  if (retainFree) {
    const base = (extra: PlacementOption | null, kind: PlacementOption['kind']): PlacementOption => ({
      kind,
      newBlocks: extra?.newBlocks ?? [],
      retainedIds,
      placedMinutes: rt.originalsMinutes + (extra?.placedMinutes ?? 0),
      bufferRelaxed: extra?.bufferRelaxed ?? false,
    })
    const retainState: SearchState = { ...state, occupied: [...state.occupied, ...rt.originalIntervals].sort((a, b) => a.start - b.start) }
    if (remainder === 0) retainOptions.push(base(null, 'retain'))
    else if (rt.allowSplit && (remainder >= rt.min || rt.exceptionAllowed)) {
      for (const f of freshPlacements(rt, remainder, retainState, env)) retainOptions.push(base(f, 'retain'))
    }
  }
  const replace = freshPlacements(rt, rt.targetPrime, state, env)
  if (env.strategy === 'least-changes') {
    push(retainOptions)
    push(replace)
  } else {
    push(replace)
    push(retainOptions)
  }
  if (options.length === 0 && retainFree) {
    // Not everything fits: keep the existing allocation and place what can still be placed beyond it.
    const retainState: SearchState = { ...state, occupied: [...state.occupied, ...rt.originalIntervals].sort((a, b) => a.start - b.start) }
    const partial = remainder > 0 ? bestPartial(rt, remainder, retainState, env) : null
    push([{ kind: 'retain', newBlocks: partial?.newBlocks ?? [], retainedIds, placedMinutes: rt.originalsMinutes + (partial?.placedMinutes ?? 0), bufferRelaxed: false }])
  }
  return options
}

export const skipOption = (): PlacementOption => ({ kind: 'skip', newBlocks: [], retainedIds: [], placedMinutes: 0, bufferRelaxed: false })
export { minutesOf }
