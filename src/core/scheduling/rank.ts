import { areDiverse, diversityDistance, type CanonicalForm } from './canonical'
import { SCHEDULING } from './constants'
import { analyzeCandidate, scoreTier, type Analyzed } from './scoring'
import type { GeneratedCandidate, ObjectiveId, ScoredCandidate, SchedulingContext, SelectedCandidate, SelectionReason } from './types'

/**
 * Ranking and selection (ADR-043, ADR-044).
 *  1. Candidates the acceptance check refuses are dropped first (the independent validator plugs in here in a later
 *     step), so an invalid top candidate can never block a valid lower one. Scores are normalized afterwards.
 *  2. Complete candidates always outrank partial ones. When any complete candidate remains, only complete ones are
 *     returned; partial ones are returned only when no complete one exists.
 *  3. Complete tier order: composite score. Partial tier order: priority-weighted unscheduled minutes, then total
 *     unscheduled minutes, then composite. Only partial candidates not beaten on both coverage measures are eligible, so
 *     each returned partial one offers a different coverage trade-off.
 *  4. Selection: the best candidate, then the best candidate of each objective, then the next best, each only if it
 *     differs enough from everything chosen (diversity threshold). At most five. Never padded.
 * Every tie is broken by the canonical signature, so the result does not depend on input order.
 */
export interface SelectionOptions {
  /** Return false to drop a candidate before scoring (later: the independent validator). */
  accept?: (candidate: GeneratedCandidate) => boolean
}

export interface SelectionResult {
  tier: 'complete' | 'partial' | 'none'
  selected: SelectedCandidate[]
  /** The scored candidates of the winning tier, in rank order. */
  scored: ScoredCandidate[]
  rejected: number
  tierSize: number
  notSelected: number
  partialsOmitted: number
}

const OBJECTIVES: readonly ObjectiveId[] = ['finish-early', 'fewer-interruptions', 'balanced-workload', 'more-breathing-room', 'least-changes']
const round = (x: number) => Math.round(x * 1e9)
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function rawOf(item: ScoredCandidate, objective: ObjectiveId): number {
  const r = item.metrics.raw
  switch (objective) {
    case 'finish-early':
      return r.early
    case 'fewer-interruptions':
      return r.fragmentation
    case 'balanced-workload':
      return r.balance
    case 'more-breathing-room':
      return r.breathing
    case 'least-changes':
      return r.change ?? 0
  }
}

function rankOrder(a: ScoredCandidate, b: ScoredCandidate): number {
  if (a.tier === 'partial') {
    return a.metrics.weightedUnscheduledMinutes - b.metrics.weightedUnscheduledMinutes || a.metrics.unscheduledMinutes - b.metrics.unscheduledMinutes || round(a.composite) - round(b.composite) || cmp(a.signature, b.signature)
  }
  return round(a.composite) - round(b.composite) || round(a.metrics.raw.early) - round(b.metrics.raw.early) || cmp(a.signature, b.signature)
}

/** Partial candidates that no other partial candidate beats on both priority-weighted and total unscheduled minutes. */
function coverageFrontier(items: readonly ScoredCandidate[]): ScoredCandidate[] {
  return items.filter(
    (i) =>
      !items.some((j) => {
        const w = j.metrics.weightedUnscheduledMinutes
        const t = j.metrics.unscheduledMinutes
        const iw = i.metrics.weightedUnscheduledMinutes
        const it = i.metrics.unscheduledMinutes
        return w <= iw && t <= it && (w < iw || t < it)
      }),
  )
}

export function selectProposals(ctx: SchedulingContext, candidates: readonly GeneratedCandidate[], outstandingExcluded: number, options: SelectionOptions = {}): SelectionResult {
  const accepted = options.accept ? candidates.filter((c) => options.accept?.(c)) : [...candidates]
  const rejected = candidates.length - accepted.length
  const completeIn = accepted.filter((c) => c.complete)
  const tier: SelectionResult['tier'] = completeIn.length > 0 ? 'complete' : accepted.length > 0 ? 'partial' : 'none'
  const inTier = tier === 'complete' ? completeIn : tier === 'partial' ? accepted : []
  const partialsOmitted = tier === 'complete' ? accepted.length - completeIn.length : 0
  if (tier === 'none') return { tier, selected: [], scored: [], rejected, tierSize: 0, notSelected: 0, partialsOmitted }

  const analyzed: Analyzed[] = inTier.map((c) => analyzeCandidate(ctx, c, outstandingExcluded))
  const formOf = new Map<string, CanonicalForm>(analyzed.map((a) => [a.candidate.id, a.form]))
  const scored = scoreTier(analyzed, ctx.mode).sort(rankOrder)
  const eligible = tier === 'partial' ? coverageFrontier(scored) : scored
  const form = (s: ScoredCandidate) => formOf.get(s.candidate.id) as CanonicalForm

  const max = SCHEDULING.limits.candidatesMax
  const chosen: { item: ScoredCandidate; reason: SelectionReason }[] = []
  const diverseFromChosen = (item: ScoredCandidate) => chosen.every((c) => areDiverse(form(item), form(c.item)))
  const tryAdd = (item: ScoredCandidate, reason: SelectionReason): boolean => {
    if (chosen.length >= max || chosen.some((c) => c.item === item) || !diverseFromChosen(item)) return false
    chosen.push({ item, reason })
    return true
  }

  const best = eligible[0] as ScoredCandidate
  tryAdd(best, 'best-overall')

  const champion = (objective: ObjectiveId): ScoredCandidate =>
    [...eligible].sort((a, b) => round(rawOf(a, objective)) - round(rawOf(b, objective)) || rankOrder(a, b))[0] as ScoredCandidate
  const objectives = OBJECTIVES.filter((o) => o !== 'least-changes' || ctx.mode === 'reorganize')

  if (tier === 'partial') {
    const mostCoverage = [...eligible].sort((a, b) => a.metrics.unscheduledMinutes - b.metrics.unscheduledMinutes || rankOrder(a, b))[0] as ScoredCandidate
    tryAdd(mostCoverage, 'most-coverage')
    // Each other coverage point on the frontier is a different trade-off. Same-coverage placements are not: they compete as 'next-best'.
    const covers = (item: ScoredCandidate) => `${String(item.metrics.weightedUnscheduledMinutes)}/${String(item.metrics.unscheduledMinutes)}`
    for (const item of eligible) if (!chosen.some((c) => covers(c.item) === covers(item))) tryAdd(item, 'priority-coverage')
  }
  const champions = new Map<ObjectiveId, ScoredCandidate>()
  for (const objective of objectives) {
    const c = champion(objective)
    champions.set(objective, c)
    tryAdd(c, objective)
  }
  for (const item of eligible) tryAdd(item, 'next-best')

  // Order by rank, then label what each one stands for.
  chosen.sort((a, b) => rankOrder(a.item, b.item))
  const represents = new Map<ScoredCandidate, ObjectiveId[]>(chosen.map((c) => [c.item, []]))
  for (const [objective, c] of champions) {
    const owner = chosen.find((x) => x.item === c) ?? chosen.find((x) => !areDiverse(form(c), form(x.item)))
    if (owner) represents.get(owner.item)?.push(objective)
  }
  const selected: SelectedCandidate[] = chosen.map(({ item, reason }, i) => {
    const distances = chosen.filter((o) => o.item !== item).map((o) => diversityDistance(form(item), form(o.item)))
    return {
      ...item,
      rank: i + 1,
      objective: i === 0 ? 'best-overall' : reason === 'best-overall' ? 'next-best' : reason,
      represents: represents.get(item) ?? [],
      nearestDistance: distances.length === 0 ? null : Math.min(...distances),
    }
  })
  return { tier, selected, scored, rejected, tierSize: scored.length, notSelected: scored.length - selected.length, partialsOmitted }
}
