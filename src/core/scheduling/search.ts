import { SCHEDULING } from './constants'
import { addBlocks, overlapMs } from './occupancy'
import { placementOptions, type PlacementOption, type SearchEnv, type SearchState, type TaskRuntime } from './placements'

const MS = 60_000

/** One finished arrangement of every eligible task, before it is turned into a candidate. */
export interface Leaf {
  options: PlacementOption[]
  order: number[]
  complete: boolean
  signature: string
}

export interface RunInput {
  runtimes: readonly TaskRuntime[]
  env: SearchEnv
  ordering: 'tightest-first' | 'deadline-first'
  /** The analysis already proved that not every task can be placed, so leaving a task out is a legitimate branch from the start. */
  analysisInfeasible: boolean
  maxLevel: number
  nodeCap: number
  leavesPerRun: number
}

export interface RunOutput {
  leaves: Leaf[]
  nodes: number
  levelsCompleted: number
  limitReached: boolean
  leavesTruncated: number
  conservationRejected: number
  duplicatesDropped: number
}

const spanKey = (list: readonly { start: number; end: number }[]) => list.map((b) => `${String(b.start)}-${String(b.end)}`).join(',')

export function leafSignature(runtimes: readonly TaskRuntime[], options: readonly (PlacementOption | null)[]): string {
  return runtimes
    .map((rt) => {
      const o = options[rt.index]
      return `${rt.id}:${spanKey(o?.newBlocks ?? [])}|${(o?.retainedIds ?? []).join(',')}`
    })
    .join(';')
}

/** A "replacement" that lands exactly where the old blocks were is the old schedule, not a change. */
function normalize(rt: TaskRuntime, list: PlacementOption[]): PlacementOption[] {
  if (rt.originals.length === 0) return list
  const originals = spanKey(rt.originalIntervals)
  const out: PlacementOption[] = []
  const seen = new Set<string>()
  for (const o of list) {
    const same = o.kind === 'place' && o.newBlocks.length === rt.originalIntervals.length && spanKey(o.newBlocks) === originals
    const x: PlacementOption = same ? { ...o, kind: 'retain', newBlocks: [], retainedIds: rt.originals.map((b) => b.id) } : o
    const key = `${x.kind}|${spanKey(x.newBlocks)}|${x.retainedIds.join(',')}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(x)
  }
  return out
}

/** At most `branch` ranked options, always keeping one way to retain existing blocks and the skip alternative. */
function limitBranch(list: PlacementOption[], branch: number): PlacementOption[] {
  const skip = list.find((o) => o.kind === 'skip')
  const rest = list.filter((o) => o.kind !== 'skip')
  let kept = rest.slice(0, branch)
  const retain = rest.find((o) => o.kind === 'retain')
  if (retain && !kept.includes(retain)) kept = [...kept.slice(0, Math.max(0, branch - 1)), retain]
  return skip ? [...kept, skip] : kept
}

function apply(state: SearchState, rt: TaskRuntime, option: PlacementOption, runtimes: readonly TaskRuntime[], env: SearchEnv): SearchState {
  const added = option.kind === 'retain' ? [...option.newBlocks, ...rt.originalIntervals] : option.newBlocks
  const options = [...state.options]
  options[rt.index] = option
  const order = [...state.order, rt.index]
  if (added.length === 0) return { ...state, options, order }
  const dayMinutes = [...state.dayMinutes]
  const freeMs = [...state.freeMs]
  for (const iv of added) {
    const d = env.days.of(iv.start)
    dayMinutes[d] = (dayMinutes[d] ?? 0) + (iv.end - iv.start) / MS
    for (const other of runtimes) {
      if (other.index === rt.index || options[other.index]) continue
      freeMs[other.index] = (freeMs[other.index] ?? 0) - overlapMs(other.usable, iv)
    }
  }
  return { occupied: addBlocks(state.occupied, added), dayMinutes, freeMs, options, order }
}

/** The most constrained undecided task first: need over remaining free time, nudged by priority and by the inability to split. */
function pickNext(remaining: readonly number[], state: SearchState, runtimes: readonly TaskRuntime[], ordering: RunInput['ordering']): number {
  const score = (index: number) => {
    const rt = runtimes[index] as TaskRuntime
    const free = (state.freeMs[index] as number) / MS
    if (rt.targetPrime <= 0) return 0
    const tight = free <= 0 ? Infinity : rt.targetPrime / free
    return tight * rt.orderingWeight * (rt.allowSplit ? 1 : SCHEDULING.nonSplittableOrderingMultiplier)
  }
  let best = remaining[0] as number
  let bestScore = score(best)
  for (const index of remaining.slice(1)) {
    const a = runtimes[index] as TaskRuntime
    const b = runtimes[best] as TaskRuntime
    const s = score(index)
    let diff: number
    if (ordering === 'deadline-first') diff = a.deadline - b.deadline || (s === bestScore ? 0 : bestScore - s)
    else diff = s === bestScore ? 0 : bestScore - s
    diff = diff || a.deadline - b.deadline || a.priorityRank - b.priorityRank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    if (diff < 0) {
      best = index
      bestScore = s
    }
  }
  return best
}

/**
 * Iterative limited-discrepancy search. Level L explores every arrangement in which at most L decisions took a
 * lower-ranked option, so the strategy's own preference is tried first and the cheapest alternatives next. States are
 * immutable, so backtracking restores availability by simply returning to the parent state. Budgets are node counts.
 */
export function runSearch(input: RunInput, initial: SearchState): RunOutput {
  const { runtimes, env } = input
  const out: RunOutput = { leaves: [], nodes: 0, levelsCompleted: -1, limitReached: false, leavesTruncated: 0, conservationRejected: 0, duplicatesDropped: 0 }
  const seen = new Set<string>()
  let completeLeaves = 0
  let partialLeaves = 0
  const flags = { stop: false }
  const stopped = () => flags.stop
  let anyComplete = false

  const finalize = (state: SearchState): Leaf | null => {
    let st = state
    for (const index of state.order) {
      const option = state.options[index]
      if (option?.kind !== 'skip') continue
      const rt = runtimes[index] as TaskRuntime
      const alternative = placementOptions(rt, st, env, false).find((o) => o.kind !== 'skip')
      if (alternative) st = apply(st, rt, alternative, runtimes, env)
    }
    const options = runtimes.map((rt) => st.options[rt.index] as PlacementOption)
    for (const rt of runtimes) {
      const placed = (st.options[rt.index] as PlacementOption).placedMinutes
      if (rt.originals.length > 0 && placed < rt.originalsMinutes) {
        out.conservationRejected += 1
        return null
      }
    }
    // A candidate must change something: proposing nothing is not a candidate.
    if (!options.some((o) => o.newBlocks.length > 0)) return null
    const complete = runtimes.every((rt) => (st.options[rt.index] as PlacementOption).placedMinutes >= rt.targetPrime)
    return { options, order: [...state.order], complete, signature: leafSignature(runtimes, st.options) }
  }

  const record = (state: SearchState) => {
    const leaf = finalize(state)
    if (!leaf) return
    if (seen.has(leaf.signature)) {
      out.duplicatesDropped += 1
      return
    }
    seen.add(leaf.signature)
    if (leaf.complete) {
      anyComplete = true
      if (completeLeaves >= input.leavesPerRun) return void (out.leavesTruncated += 1)
      completeLeaves += 1
    } else {
      if (partialLeaves >= input.leavesPerRun) return void (out.leavesTruncated += 1)
      partialLeaves += 1
    }
    out.leaves.push(leaf)
  }

  const dfs = (state: SearchState, remaining: readonly number[], used: number, level: number): void => {
    if (remaining.length === 0) {
      if (used === level) record(state)
      return
    }
    if (out.nodes >= input.nodeCap) {
      out.limitReached = true
      flags.stop = true
      return
    }
    out.nodes += 1
    const index = pickNext(remaining, state, runtimes, input.ordering)
    const rt = runtimes[index] as TaskRuntime
    const allowSkip = input.analysisInfeasible || (level >= 1 && !anyComplete)
    const options = limitBranch(normalize(rt, placementOptions(rt, state, env, allowSkip)), env.branch)
    const rest = remaining.filter((i) => i !== index)
    for (let i = 0; i < options.length; i++) {
      const cost = i > 0 ? 1 : 0
      if (used + cost > level) break
      dfs(apply(state, rt, options[i] as PlacementOption, runtimes, env), rest, used + cost, level)
      if (flags.stop) return
    }
  }

  const all = runtimes.map((rt) => rt.index)
  for (let level = 0; level <= input.maxLevel && !stopped(); level++) {
    dfs(initial, all, 0, level)
    if (!stopped()) out.levelsCompleted = level
  }
  return out
}
