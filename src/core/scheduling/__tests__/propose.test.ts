import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import type { AppSnapshot, TimeWindow } from '../../model/types'
import { buildContext } from '../context'
import { generateCandidates } from '../generate'
import { proposeFromGeneration, proposeSchedules, proposeSchedulesFor } from '../propose'
import { analyzeFeasibility } from '../relax'
import { BASE_MS, constructValidSchedule, randomSpec, toSnapshot } from './referenceModel'
import { mulberry32 } from '../../../test/prng'
import type { ProposalOptions } from '../propose'
import type { ProposalResult, ScheduleRequest, SelectedCandidate } from '../types'
import { checkCandidate } from './candidateChecker'
import { buildWorkload, WORKLOAD_NOW } from './workloads'

const TUE = clock('2026-12-01', '09:00')
const MIN = 60_000
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const daily = (start: string, end: string): TimeWindow => ({ daysOfWeek: ALL_DAYS, startTime: start, endTime: end })
const wed = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const wedTask = (id: string, minutes: number, windows: TimeWindow[], over = {}) => makeTask(id, { durationMinutes: minutes, deadline: at('2026-12-02', '23:00'), preferredWindows: windows, ...over })

function propose(s: AppSnapshot, now = TUE, request: ScheduleRequest = { mode: 'keep' }, options?: ProposalOptions): ProposalResult {
  const r = proposeSchedulesFor(s, now, request, options)
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.value
}
const lengths = (c: SelectedCandidate, id: string) => (c.candidate.allocations.find((a) => a.taskId === id)?.newBlocks ?? []).map((b) => (Date.parse(b.end) - Date.parse(b.start)) / MIN)
const sessions = (c: SelectedCandidate, id: string) => lengths(c, id).length
function expectAllValid(s: AppSnapshot, p: ProposalResult, now = TUE, mode: 'keep' | 'reorganize' = 'keep') {
  for (const c of p.candidates) expect(checkCandidate(s, now, c.candidate, { mode }), `${c.candidate.strategy} ${c.objective}`).toEqual([])
}

describe('FR-011 AT-12 final candidate sets', () => {
  it('has nothing to propose for an empty workload', () => {
    const p = propose(baseSnapshot())
    expect(p).toMatchObject({ kind: 'nothing-to-schedule', tier: 'none', candidates: [] })
  })

  it('offers genuinely different arrangements of a long task: one continuous session and several split ones', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('long', { durationMinutes: 480, allowSplit: true, deadline: at('2026-12-04', '20:00'), preferredWindows: [daily('08:00', '20:00')] })] })
    const p = propose(s)
    expect(p.tier).toBe('complete')
    expect(p.candidates.length).toBeGreaterThanOrEqual(2)
    expect(p.candidates.length).toBeLessThanOrEqual(5)
    expect(p.candidates.some((c) => sessions(c, 'long') === 1)).toBe(true)
    expect(p.candidates.some((c) => sessions(c, 'long') >= 3)).toBe(true)
    expect(p.candidates.map((c) => c.rank)).toEqual(p.candidates.map((_, i) => i + 1))
    expect(p.candidates[0]?.objective).toBe('best-overall')
    expect(new Set(p.candidates.map((c) => c.signature)).size).toBe(p.candidates.length)
    expectAllValid(s, p)
  })

  it('every selected candidate is complete, validated, and honest about outstanding work', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 60, [wed('09:00', '13:00')]), wedTask('b', 60, [wed('09:00', '13:00')])] })
    const p = propose(s)
    expect(p.candidates.length).toBeGreaterThan(0)
    for (const c of p.candidates) {
      expect(c.candidate.complete).toBe(true)
      expect(c.candidate.validated).toBe(true)
      expect(c.metrics.accommodatesAllOutstanding).toBe(true)
    }
    expect(p).toMatchObject({ status: 'feasible-found', validated: true })
    // The generator itself still never claims feasibility.
    expect(p.generation.claims.feasibleFound).toBe(false)
    expect(p.generation.candidates.every((c) => !c.validated)).toBe(true)
    expectAllValid(s, p)
  })

  it('removes duplicates found through different search paths and reports it', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 60, [wed('09:00', '13:00')]), wedTask('b', 60, [wed('09:00', '13:00')])] })
    const p = propose(s)
    expect(p.pipeline.generated).toBe(p.generation.candidates.length)
    expect(p.pipeline.exactDuplicatesRemoved).toBeGreaterThanOrEqual(0)
    expect(new Set(p.candidates.map((c) => c.signature)).size).toBe(p.candidates.length)
    expect(p.pipeline.notSelected).toBeGreaterThan(0)
  })

  it('returns fewer than three when only one meaningful alternative exists', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('only', 60, [wed('09:00', '10:00')])] })
    const p = propose(s)
    expect(p.candidates).toHaveLength(1)
    expect(p.kind).toBe('candidates')
    expectAllValid(s, p)
  })

  it('schedules a 100-minute task as two 50-minute sessions when the range is 45 to 50 minutes', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('odd', 100, [wed('08:00', '20:00')], { allowSplit: true, minSessionMinutes: 45, maxSessionMinutes: 50 })] })
    const p = propose(s)
    expect(p.candidates.length).toBeGreaterThan(0)
    for (const c of p.candidates) expect(lengths(c, 'odd')).toEqual([50, 50])
    expectAllValid(s, p)
  })
})

describe('FR-011 AT-38 partial candidates and coverage trade-offs', () => {
  const tradeOff = () =>
    withItems(baseSnapshot(), {
      tasks: [wedTask('big', 90, [wed('09:00', '11:00')], { priority: 'high' }), wedTask('s1', 60, [wed('09:00', '11:00')], { priority: 'low' }), wedTask('s2', 60, [wed('09:00', '11:00')], { priority: 'low' })],
    })

  it('keeps the priority-first and the more-coverage alternatives, in that order, and nothing worse than either', () => {
    const s = tradeOff()
    const p = propose(s)
    expect(p.tier).toBe('partial')
    expect(p.kind).toBe('candidates')
    const scheduled = p.candidates.map((c) => c.candidate.allocations.filter((a) => a.status === 'complete').map((a) => a.taskId).sort().join('+'))
    // Two coverage classes: big alone (weighted 240, total 120) and s1 + s2 (weighted 360, total 90). Neither beats the other.
    expect([...new Set(scheduled)]).toEqual(['big', 's1+s2'])
    expect(scheduled[0]).toBe('big')
    expect(p.candidates[0]?.metrics.weightedUnscheduledMinutes).toBe(2 * 60 + 2 * 60)
    expect(p.candidates.find((c) => c.objective === 'most-coverage')?.metrics.unscheduledMinutes).toBe(90)
    expect(p.candidates.every((c) => c.metrics.unscheduledMinutes === 120 || c.metrics.unscheduledMinutes === 90)).toBe(true)
    // Same-coverage placements are plain alternatives, not extra coverage trade-offs.
    expect(p.candidates.filter((c) => c.objective === 'priority-coverage')).toEqual([])
    for (const c of p.candidates) {
      expect(c.candidate.complete).toBe(false)
      expect(c.metrics.accommodatesAllOutstanding).toBe(false)
    }
    expectAllValid(s, p)
  })

  it('reports the unscheduled work per priority for each partial alternative', () => {
    const p = propose(tradeOff())
    const first = p.candidates[0]
    expect(first?.metrics.unscheduledByPriority.low).toBe(first?.metrics.unscheduledMinutes)
    expect(first?.metrics.unscheduledByPriority.high).toBe(0)
  })
})

describe('FR-011 excluded and overdue tasks', () => {
  it('a complete schedule of the eligible tasks does not claim to cover an overdue task', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('late', { deadline: at('2026-12-01', '08:00') }), wedTask('ok', 60, [wed('09:00', '12:00')])] })
    const p = propose(s)
    expect(p.generation.outstandingNotCovered).toEqual([{ taskId: 'late', reason: 'deadline-passed' }])
    expect(p.candidates.length).toBeGreaterThan(0)
    for (const c of p.candidates) {
      expect(c.candidate.complete).toBe(true)
      expect(c.candidate.coversAllOutstanding).toBe(false)
      expect(c.metrics).toMatchObject({ outstandingExcludedTasks: 1, accommodatesAllOutstanding: false })
    }
  })

  it('tasks left out of the request count as outstanding', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('x', 60, [wed('09:00', '12:00')]), wedTask('y', 60, [wed('09:00', '12:00')])] })
    const p = propose(s, TUE, { mode: 'keep', taskIds: ['x'] })
    for (const c of p.candidates) expect(c.metrics.accommodatesAllOutstanding).toBe(false)
  })
})

describe('FR-013 Reorganize: least changes and preserved work', () => {
  const crowded = () =>
    withItems(baseSnapshot(), {
      tasks: [wedTask('a', 120, [wed('09:00', '13:00')]), wedTask('b', 60, [wed('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))],
    })

  it('offers the schedule that keeps the existing block, labeled as least changes, next to others', () => {
    const s = crowded()
    const p = propose(s, TUE, { mode: 'reorganize' })
    expect(p.tier).toBe('complete')
    const kept = p.candidates.find((c) => c.candidate.allocations.find((a) => a.taskId === 'a')?.retainedBlockIds.includes('blk'))
    expect(kept).toBeDefined()
    expect(kept?.represents).toContain('least-changes')
    expect(kept?.metrics.existingBlocks.kept).toBe(1)
    expect(p.candidates.length).toBeGreaterThanOrEqual(2)
    expectAllValid(s, p, TUE, 'reorganize')
  })

  it('never reduces what was previously allocated and preserves past and ongoing blocks', () => {
    const now = clock('2026-12-02', '10:00')
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('t', 240, [wed('09:00', '17:00')], { allowSplit: true })],
      blocks: [makeBlock('past', 't', at('2026-12-01', '09:00'), at('2026-12-01', '10:00')), makeBlock('ongoing', 't', at('2026-12-02', '09:30'), at('2026-12-02', '10:30'))],
    })
    const p = propose(s, now, { mode: 'reorganize' })
    expect(p.candidates.length).toBeGreaterThan(0)
    for (const c of p.candidates) {
      expect(c.metrics.preservedMinutes).toBe(120)
      expect(c.candidate.allocations[0]?.placedMinutes).toBe(120)
    }
    expectAllValid(s, p, now, 'reorganize')
  })

  it('when no better arrangement exists the result is the retained schedule, not a candidate', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('a', 120, [wed('09:00', '11:00')]), wedTask('b', 120, [wed('09:00', '11:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))],
    })
    const p = propose(s, TUE, { mode: 'reorganize' })
    expect(p.kind).toBe('no-valid-reorganization')
    expect(p.candidates).toEqual([])
    expect(p.generation.baselineRetained).toBe(true)
  })
})

describe('FR-011 determinism and the acceptance boundary', () => {
  const s = () =>
    withItems(baseSnapshot(), {
      tasks: [wedTask('a', 90, [wed('09:00', '15:00')], { allowSplit: true }), wedTask('b', 60, [wed('09:00', '15:00')]), wedTask('c', 45, [wed('09:00', '15:00')], { priority: 'high' })],
      events: [makeEvent('e', { start: at('2026-12-02', '12:00'), end: at('2026-12-02', '13:00') })],
    })

  it('gives identical results on repeated runs and regardless of storage order', () => {
    const snapshot = s()
    const reversed = { ...snapshot, flexibleTasks: [...snapshot.flexibleTasks].reverse() }
    const first = JSON.stringify(propose(snapshot))
    expect(JSON.stringify(propose(snapshot))).toBe(first)
    expect(JSON.stringify(propose(reversed))).toBe(first)
  })

  it('an invalid top-ranked candidate does not prevent a valid lower-ranked one from being returned', () => {
    const snapshot = s()
    const base = propose(snapshot)
    expect(base.candidates.length).toBeGreaterThan(2)
    const top = base.candidates[0] as SelectedCandidate
    const p = propose(snapshot, TUE, { mode: 'keep' }, { accept: (c) => c.id !== top.candidate.id })
    expect(p.pipeline.rejected).toBeGreaterThanOrEqual(1)
    expect(p.candidates.map((c) => c.candidate.id)).not.toContain(top.candidate.id)
    expect(p.candidates.length).toBeGreaterThan(0)
    expect(p.candidates[0]?.rank).toBe(1)
    for (const c of p.candidates) expect(c.candidate.validated).toBe(true)
  })

  it('returns no candidates, not the rejected ones, when everything is refused', () => {
    const p = propose(s(), TUE, { mode: 'keep' }, { accept: () => false })
    expect(p.candidates).toEqual([])
    expect(p.kind).toBe('none-found')
    expect(p.tier).toBe('none')
  })
})

describe('FR-011 selected candidates are valid on generated benchmark workloads', () => {
  it.each([
    ['realistic', 10],
    ['tight', 10],
    ['reorganize', 10],
    ['adversarial', 10],
  ] as const)('%s with %i tasks', (kind, n) => {
    const w = buildWorkload(kind, n)
    const p = propose(w.snapshot, WORKLOAD_NOW, w.request)
    expect(p.candidates.length).toBeLessThanOrEqual(5)
    expectAllValid(w.snapshot, p, WORKLOAD_NOW, w.request.mode)
    for (const c of p.candidates) expect(c.tier).toBe(p.tier)
  })
})

describe('FR-011 AT-38 validation status: proven, found or unknown', () => {
  const tight = () => withItems(baseSnapshot(), { tasks: [wedTask('a', 240, [wed('09:00', '13:00')]), wedTask('b', 240, [wed('09:00', '13:00')])] })

  it('feasible-found requires a validated complete candidate', () => {
    const p = propose(withItems(baseSnapshot(), { tasks: [wedTask('a', 60, [wed('09:00', '13:00')])] }))
    expect(p).toMatchObject({ status: 'feasible-found', tier: 'complete', validated: true })
  })

  it('partial validated candidates are valid schedules but never make the problem feasible', () => {
    const p = propose(tight())
    expect(p.tier).toBe('partial')
    expect(p.status).toBe('infeasible-proven')
    for (const c of p.candidates) expect(c.candidate.validated).toBe(true)
  })

  it('exhausting the search without a result is unknown, not infeasible', () => {
    const many = withItems(baseSnapshot(), { tasks: Array.from({ length: 6 }, (_, i) => wedTask(`t${String(i)}`, 30, [wed('09:00', '17:00')])) })
    const p = propose(many, TUE, { mode: 'keep' }, { limits: { nodesPerRun: 2 } })
    expect(p.candidates).toEqual([])
    expect(p.status).toBe('unknown')
    expect(p.generation.search.limitReached).toBe(true)
    expect(p.generation.claims.infeasibleProven).toBe(false)
  })

  it('without a snapshot to validate against, nothing is marked validated or feasible', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 60, [wed('09:00', '13:00')])] })
    const built = buildContext(s, TUE, { mode: 'keep' })
    if (!built.ok) throw new Error('ctx')
    const p = proposeSchedules(built.value, analyzeFeasibility(built.value), {}, s)
    expect(p.validated).toBe(false)
    expect(p.status).toBe('unknown')
    for (const c of p.candidates) expect(c.candidate.validated).toBe(false)
  })

  it('an invalid top-ranked candidate cannot get through, and the next valid one is returned', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 60, [wed('09:00', '13:00')]), wedTask('b', 60, [wed('09:00', '13:00')])] })
    const built = buildContext(s, TUE, { mode: 'keep' })
    if (!built.ok) throw new Error('ctx')
    const generation = generateCandidates(built.value, analyzeFeasibility(built.value), {}, s)
    const baseline = proposeFromGeneration(built.value, generation, { validation: { snapshot: s, now: TUE, request: { mode: 'keep' } } })
    const top = baseline.candidates[0]
    expect(top).toBeDefined()
    // Corrupt the best candidate so that its block overlaps the other task's block.
    const corrupted = generation.candidates.map((c) =>
      c.id === top?.candidate.id ? { ...c, allocations: c.allocations.map((a, i) => (i === 0 ? { ...a, newBlocks: [{ start: at('2026-12-02', '07:00'), end: at('2026-12-02', '08:00') }] } : a)) } : c,
    )
    const p = proposeFromGeneration(built.value, { ...generation, candidates: corrupted }, { validation: { snapshot: s, now: TUE, request: { mode: 'keep' } } })
    expect(p.pipeline.rejected).toBeGreaterThanOrEqual(1)
    expect(p.candidates.length).toBeGreaterThan(0)
    expect(p.candidates.map((c) => c.candidate.id)).not.toContain(top?.candidate.id)
    expect(p.status).toBe('feasible-found')
    for (const c of p.candidates) expect(checkCandidate(s, TUE, c.candidate, { mode: 'keep' })).toEqual([])
  })

  it('the generator never produces something the validator rejects, on benchmark and random workloads', () => {
    for (const [kind, n] of [['realistic', 10], ['tight', 10], ['adversarial', 10], ['reorganize', 10], ['overloaded', 4]] as const) {
      const w = buildWorkload(kind, n)
      const p = propose(w.snapshot, WORKLOAD_NOW, w.request)
      expect(p.pipeline.rejected, kind).toBe(0)
    }
    for (let seed = 1; seed <= 60; seed++) {
      const rng = mulberry32(seed * 977)
      const { spec } = constructValidSchedule(rng, randomSpec(rng, { grid: 15, days: 2, maxTasks: 4, busyGrid: 1 }), { allowOdd: true })
      if (spec.tasks.length === 0) continue
      const r = proposeSchedulesFor(toSnapshot(spec), new Date(BASE_MS), { mode: 'keep' })
      if (!r.ok) throw new Error('ctx')
      expect(r.value.pipeline.rejected, `seed ${String(seed)}`).toBe(0)
      // A validated complete candidate contradicts a proof of infeasibility, so that must never happen.
      if (r.value.status === 'feasible-found') expect(r.value.generation.analysis.status).not.toBe('infeasible-proven')
    }
  })
})
