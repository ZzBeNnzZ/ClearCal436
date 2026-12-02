import { at, baseSnapshot, clock, makeBlock, makeTask, withItems } from '../../../test/builders'
import { canonicalForm, dedupeCanonical, diversityDistance, diversityThreshold, type CanonicalForm } from '../canonical'
import { selectProposals } from '../rank'
import type { GeneratedCandidate, ScoredCandidate, SchedulingContext } from '../types'
import { ctxOf, synth, type SynthSpec } from './synthetic'

const TUE = clock('2026-12-01', '09:00')
const d = (date: string, time: string) => at(date, time)
const span = (date: string, from: string, to: string): [string, string] => [d(date, from), d(date, to)]
const ids = (list: { candidate: GeneratedCandidate }[]) => list.map((s) => s.candidate.id)

/** One splittable 120-minute task, due Friday, with default windows. */
const solo = () => withItems(baseSnapshot(), { tasks: [makeTask('a', { durationMinutes: 120, allowSplit: true, deadline: d('2026-12-04', '17:00') })] })
/** a: 120 high, b: 60 low, due Wed and Thu. */
const two = () =>
  withItems(baseSnapshot(), {
    tasks: [
      makeTask('a', { durationMinutes: 120, allowSplit: true, priority: 'high', deadline: d('2026-12-02', '17:00') }),
      makeTask('b', { durationMinutes: 60, allowSplit: true, priority: 'low', deadline: d('2026-12-03', '17:00') }),
    ],
  })

const form = (ctx: SchedulingContext, spec: SynthSpec): CanonicalForm => canonicalForm(ctx, synth(ctx, spec))

describe('FR-011 canonical candidate comparison', () => {
  const ctx = ctxOf(two(), TUE)

  it('ignores block order, candidate ids, strategies and decision order', () => {
    const one = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '10:00'), span('2026-12-02', '13:00', '14:00')] }, b: { blocks: [span('2026-12-03', '09:00', '10:00')] } }, { id: 'x1', strategy: 'early' })
    const two2 = synth(ctx, { a: { blocks: [span('2026-12-02', '13:00', '14:00'), span('2026-12-02', '09:00', '10:00')] }, b: { blocks: [span('2026-12-03', '09:00', '10:00')] } }, { id: 'zz', strategy: 'balanced', ordering: 'deadline-first', decisionOrder: ['b', 'a'] })
    expect(canonicalForm(ctx, one).signature).toBe(canonicalForm(ctx, two2).signature)
  })

  it('treats a retained existing block and a new block in the same place as the same schedule', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [makeTask('t', { durationMinutes: 60, deadline: d('2026-12-03', '17:00') })],
      blocks: [makeBlock('keep', 't', d('2026-12-02', '09:00'), d('2026-12-02', '10:00'))],
    })
    const r = ctxOf(s, TUE, 'reorganize')
    expect(form(r, { t: { retained: ['keep'] } }).signature).toBe(form(r, { t: { blocks: [span('2026-12-02', '09:00', '10:00')] } }).signature)
  })

  it('tells genuinely different schedules apart', () => {
    const a = form(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] } })
    const b = form(ctx, { a: { blocks: [span('2026-12-02', '09:15', '11:15')] } })
    const c = form(ctx, { b: { blocks: [span('2026-12-02', '09:00', '10:00')] } })
    expect(new Set([a.signature, b.signature, c.signature]).size).toBe(3)
  })

  it('removes exact duplicates and keeps the smallest id, whatever the input order', () => {
    const spec = { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-03', '09:00', '10:00')] } }
    const dupes = [synth(ctx, spec, { id: 'c-3' }), synth(ctx, spec, { id: 'c-1' }), synth(ctx, spec, { id: 'c-2' }), synth(ctx, { a: { blocks: [span('2026-12-02', '10:00', '12:00')] } }, { id: 'other' })]
    const forward = dedupeCanonical(ctx, dupes)
    const backward = dedupeCanonical(ctx, [...dupes].reverse())
    expect(forward.removed).toBe(2)
    expect(forward.unique.map((c) => c.id).sort()).toEqual(['c-1', 'other'])
    expect(backward.unique.map((c) => c.id).sort()).toEqual(['c-1', 'other'])
  })
})

describe('FR-011 diversity distance and threshold', () => {
  const ctx = ctxOf(two(), TUE)
  const base = form(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:00', '12:00')] } })

  it('session boundaries: the minutes of scheduled time that differ', () => {
    const longer = form(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:30')] }, b: { blocks: [span('2026-12-02', '11:30', '12:30')] } })
    // a gains 30 minutes at the end; b moves 30 minutes later (30 + 30).
    expect(diversityDistance(base, longer)).toBe(30 + 60)
    const shifted = form(ctx, { a: { blocks: [span('2026-12-02', '09:15', '11:15')] }, b: { blocks: [span('2026-12-02', '11:15', '12:15')] } })
    expect(diversityDistance(base, shifted)).toBe(30 + 30)
  })

  it('task placement: swapping two tasks differs by all of both', () => {
    const one = form(ctx, { a: { blocks: [span('2026-12-02', '09:00', '10:00')] }, b: { blocks: [span('2026-12-02', '10:00', '11:00')] } })
    const swapped = form(ctx, { a: { blocks: [span('2026-12-02', '10:00', '11:00')] }, b: { blocks: [span('2026-12-02', '09:00', '10:00')] } })
    expect(diversityDistance(one, swapped)).toBe(240)
  })

  it('scheduled coverage: a task missing in one candidate counts its minutes and its sessions', () => {
    const without = form(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] } })
    expect(diversityDistance(base, without)).toBe(60 + 30)
  })

  it('session count: continuous versus split adds the session-count difference to the moved minutes', () => {
    const continuous = form(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] } })
    const split = form(ctx, { a: { blocks: [span('2026-12-02', '09:00', '10:00'), span('2026-12-02', '10:15', '11:15')] } })
    // 30 minutes of time differ, plus one more session (30).
    expect(diversityDistance(continuous, split)).toBe(60)
  })

  it('is symmetric and zero for identical schedules', () => {
    const other = form(ctx, { a: { blocks: [span('2026-12-03', '09:00', '11:00')] } })
    expect(diversityDistance(base, other)).toBe(diversityDistance(other, base))
    expect(diversityDistance(base, base)).toBe(0)
  })

  it('the threshold is 60 minutes, or 10 percent of the larger schedule when that is more', () => {
    expect(diversityThreshold(base, base)).toBe(60)
    const day = (date: string) => span(date, '08:00', '18:00')
    const s = withItems(baseSnapshot(), { tasks: [makeTask('big', { durationMinutes: 1200, allowSplit: true, deadline: d('2026-12-10', '23:00') })] })
    const c = ctxOf(s, TUE)
    const large = form(c, { big: { blocks: [day('2026-12-02'), day('2026-12-03')] } })
    expect(large.placedMinutes).toBe(1200)
    expect(diversityThreshold(large, base)).toBe(120)
  })
})

describe('FR-011 selection: complete before partial, deduplication, diversity', () => {
  const ctx = ctxOf(solo(), TUE)
  const mk = (id: string, blocks: [string, string][]) => synth(ctx, { a: { blocks } }, { id })
  const c1 = mk('c1', [span('2026-12-02', '09:00', '11:00')])
  const near = mk('near', [span('2026-12-02', '09:15', '11:15')])
  const c2 = mk('c2', [span('2026-12-02', '09:30', '11:30')])
  const c3 = mk('c3', [span('2026-12-03', '09:00', '11:00')])
  const split = mk('split', [span('2026-12-02', '09:00', '10:00'), span('2026-12-02', '10:15', '11:15')])

  it('drops a near-identical schedule that offers no meaningful benefit, and keeps real alternatives', () => {
    const r = selectProposals(ctx, [near, c1, c3, c2], 0)
    expect(ids(r.selected)).not.toContain('near')
    expect(ids(r.selected).sort()).toEqual(['c1', 'c2', 'c3'])
    expect(r.notSelected).toBe(1)
  })

  it('keeps a continuous and a split arrangement of the same work as separate alternatives', () => {
    const r = selectProposals(ctx, [c1, split], 0)
    expect(ids(r.selected).sort()).toEqual(['c1', 'split'])
  })

  it('does not return the top composite scores when they are near-identical: a worse but different schedule is kept', () => {
    const r = selectProposals(ctx, [c1, near, c3], 0)
    expect(ids(r.selected).sort()).toEqual(['c1', 'c3'])
    const composite = (id: string) => selectProposals(ctx, [c1, near, c3], 0).scored.find((s) => s.candidate.id === id)?.composite
    expect(composite('near')).toBeLessThan(composite('c3') as number)
  })

  it('returns at most five alternatives', () => {
    const many = Array.from({ length: 9 }, (_, i) => mk(`m${String(i)}`, [span('2026-12-02', i < 5 ? '08:00' : '14:00', i < 5 ? '10:00' : '16:00')].map(([s, e]) => [new Date(Date.parse(s) + i * 60 * 60_000).toISOString(), new Date(Date.parse(e) + i * 60 * 60_000).toISOString()] as [string, string])))
    const r = selectProposals(ctx, many, 0)
    expect(r.selected.length).toBe(5)
    expect(r.selected.map((s) => s.rank)).toEqual([1, 2, 3, 4, 5])
  })

  it('returns fewer than three when fewer meaningful alternatives exist, and never pads', () => {
    expect(selectProposals(ctx, [], 0)).toMatchObject({ tier: 'none', selected: [] })
    expect(selectProposals(ctx, [c1], 0).selected).toHaveLength(1)
    expect(selectProposals(ctx, [c1, near], 0).selected).toHaveLength(1)
    expect(selectProposals(ctx, [c1, near, c3], 0).selected).toHaveLength(2)
  })

  it('is deterministic: the same pool in any order gives the same ranked ids', () => {
    const pool = [c1, near, c2, c3, split]
    const reference = ids(selectProposals(ctx, pool, 0).selected)
    for (const order of [[4, 3, 2, 1, 0], [2, 0, 4, 1, 3], [1, 3, 0, 2, 4]]) expect(ids(selectProposals(ctx, order.map((i) => pool[i] as GeneratedCandidate), 0).selected)).toEqual(reference)
  })

  it('labels every selected candidate and ranks from 1', () => {
    const r = selectProposals(ctx, [c1, c2, c3, split], 0)
    expect(r.selected[0]?.objective).toBe('best-overall')
    expect(r.selected.map((s) => s.rank)).toEqual(r.selected.map((_, i) => i + 1))
    for (const s of r.selected) expect(s.candidate.validated).toBe(false)
  })

  it('records the nearest distance to another selected candidate', () => {
    const r = selectProposals(ctx, [c1, c3], 0)
    expect(r.selected[0]?.nearestDistance).toBe(r.selected[1]?.nearestDistance)
    expect(r.selected[0]?.nearestDistance).toBe(diversityDistance(canonicalForm(ctx, c1), canonicalForm(ctx, c3)))
    expect(selectProposals(ctx, [c1], 0).selected[0]?.nearestDistance).toBeNull()
  })
})

describe('FR-011 complete schedules always outrank partial schedules', () => {
  const ctx = ctxOf(two(), TUE)
  const complete = synth(ctx, { a: { blocks: [span('2026-12-02', '15:00', '17:00')] }, b: { blocks: [span('2026-12-03', '16:00', '17:00')] } }, { id: 'complete-late' })
  // Excellent on every score, but b is missing.
  const partial = synth(ctx, { a: { blocks: [span('2026-12-01', '10:00', '12:00')] } }, { id: 'partial-early' })

  it('a complete candidate ranks first even when a partial one scores better on every metric', () => {
    const r = selectProposals(ctx, [partial, complete], 0)
    expect(r.tier).toBe('complete')
    expect(ids(r.selected)).toEqual(['complete-late'])
    expect(r.partialsOmitted).toBe(1)
    expect(r.selected[0]?.tier).toBe('complete')
  })

  it('falls back to partial candidates only when no complete one is accepted', () => {
    const r = selectProposals(ctx, [partial, complete], 0, { accept: (c) => c.id !== 'complete-late' })
    expect(r.tier).toBe('partial')
    expect(ids(r.selected)).toEqual(['partial-early'])
    expect(r.rejected).toBe(1)
  })

  it('partial candidates never claim to accommodate everything', () => {
    const r = selectProposals(ctx, [partial], 0)
    expect(r.selected[0]?.metrics.accommodatesAllOutstanding).toBe(false)
    expect(r.selected[0]?.candidate.complete).toBe(false)
  })
})

describe('FR-011 partial candidates: priority-weighted coverage versus total coverage', () => {
  const s = withItems(baseSnapshot(), {
    tasks: [
      makeTask('hi', { durationMinutes: 90, priority: 'high', deadline: d('2026-12-02', '12:00') }),
      makeTask('lo', { durationMinutes: 120, priority: 'low', deadline: d('2026-12-02', '12:00') }),
    ],
  })
  const ctx = ctxOf(s, TUE)
  const onlyHi = synth(ctx, { hi: { blocks: [span('2026-12-02', '09:00', '10:30')] } }, { id: 'only-hi' })
  const onlyLo = synth(ctx, { lo: { blocks: [span('2026-12-02', '09:00', '11:00')] } }, { id: 'only-lo' })
  const neither = synth(ctx, {}, { id: 'neither' })
  const halfHi = synth(ctx, { hi: { blocks: [span('2026-12-02', '09:00', '09:45')] } }, { id: 'half-hi' })

  it('ranks by priority-weighted unscheduled minutes and keeps the candidate with more total coverage as a trade-off', () => {
    const r = selectProposals(ctx, [onlyLo, onlyHi, neither, halfHi], 0)
    // only-hi leaves 120 low minutes (weighted 240, total 120); only-lo leaves 90 high minutes (weighted 360, total 90).
    expect(r.tier).toBe('partial')
    expect(ids(r.selected)).toEqual(['only-hi', 'only-lo'])
    expect(r.selected[0]?.objective).toBe('best-overall')
    expect(r.selected[1]?.objective).toBe('most-coverage')
    expect(r.selected[0]?.metrics.weightedUnscheduledMinutes).toBe(240)
    expect(r.selected[1]?.metrics.weightedUnscheduledMinutes).toBe(360)
    expect(r.selected[1]?.metrics.unscheduledMinutes).toBeLessThan(r.selected[0]?.metrics.unscheduledMinutes as number)
  })

  it('does not return a partial candidate that is worse on both measures', () => {
    const r = selectProposals(ctx, [onlyHi, neither, halfHi], 0)
    expect(ids(r.selected)).toEqual(['only-hi'])
  })
})

describe('FR-011 selection represents the different optimization strategies', () => {
  const ctx = ctxOf(two(), TUE)
  const compact = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:00', '12:00')] } }, { id: 'compact' })
  const spread = synth(ctx, { a: { blocks: [span('2026-12-01', '10:00', '11:00'), span('2026-12-02', '10:00', '11:00')] }, b: { blocks: [span('2026-12-03', '10:00', '11:00')] } }, { id: 'spread' })
  const late = synth(ctx, { a: { blocks: [span('2026-12-02', '15:00', '17:00')] }, b: { blocks: [span('2026-12-03', '16:00', '17:00')] } }, { id: 'late' })

  it('keeps the best candidate for finishing early, balance and fewer interruptions even when composites are close', () => {
    const r = selectProposals(ctx, [compact, spread, late], 0)
    expect(ids(r.selected).sort()).toEqual(['compact', 'late', 'spread'])
    const byId = Object.fromEntries(r.selected.map((s) => [s.candidate.id, s]))
    expect(byId.compact?.represents).toEqual(expect.arrayContaining(['finish-early', 'fewer-interruptions']))
    expect(byId.spread?.represents).toContain('balanced-workload')
    const all = new Set(r.selected.flatMap((s) => s.represents))
    for (const objective of ['finish-early', 'balanced-workload', 'fewer-interruptions', 'more-breathing-room'] as const) expect(all.has(objective)).toBe(true)
  })

  it('a skipped near-identical champion is credited to the candidate that stands in for it', () => {
    const nearCompact = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:15', '12:15')] } }, { id: 'near-compact' })
    const r = selectProposals(ctx, [compact, nearCompact, spread], 0)
    // near-compact leaves a 15-minute gap, so it scores better overall and is chosen. compact is the best at finishing
    // early by a hair, but only 30 minutes of its schedule differ, so near-compact stands in for it.
    expect(ids(r.selected)).toContain('near-compact')
    expect(ids(r.selected)).not.toContain('compact')
    expect(r.selected.find((s) => s.candidate.id === 'near-compact')?.represents).toContain('finish-early')
  })
})

describe('FR-013 least changes in Reorganize mode', () => {
  const s = withItems(baseSnapshot(), {
    tasks: [makeTask('t', { durationMinutes: 180, allowSplit: true, deadline: d('2026-12-03', '17:00') })],
    blocks: [makeBlock('past', 't', d('2026-11-30', '09:00'), d('2026-11-30', '10:00')), makeBlock('x', 't', d('2026-12-02', '09:00'), d('2026-12-02', '10:00')), makeBlock('y', 't', d('2026-12-02', '11:00'), d('2026-12-02', '12:00'))],
  })
  const ctx = ctxOf(s, TUE, 'reorganize')
  const keep = synth(ctx, { t: { retained: ['x', 'y'] } }, { id: 'keep-all', strategy: 'least-changes' })
  const move = synth(ctx, { t: { blocks: [span('2026-12-03', '09:00', '11:00')] } }, { id: 'move' })
  const part = synth(ctx, { t: { retained: ['x'], blocks: [span('2026-12-02', '13:00', '14:00')] } }, { id: 'part' })

  it('prefers retaining existing blocks and says so', () => {
    const r = selectProposals(ctx, [move, part, keep], 0)
    const first = r.selected[0] as ScoredCandidate & { represents: string[] }
    expect(first.candidate.id).toBe('keep-all')
    expect(first.represents).toContain('least-changes')
  })

  it('every selected candidate keeps the previously allocated work', () => {
    const r = selectProposals(ctx, [move, part, keep], 0)
    for (const sel of r.selected) {
      expect(sel.metrics.preservedMinutes).toBeGreaterThanOrEqual(60)
      expect(sel.candidate.allocations[0]?.placedMinutes).toBe(120)
    }
  })
})

describe('FR-011 excluded and overdue tasks', () => {
  it('no selected candidate claims to accommodate all outstanding work while an overdue task is left out', () => {
    const s = withItems(two(), { tasks: [makeTask('late', { deadline: d('2026-12-01', '08:00') })] })
    const ctx = ctxOf(s, TUE)
    const full = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-03', '09:00', '10:00')] } })
    expect(full.complete).toBe(true)
    const r = selectProposals(ctx, [full], 1)
    expect(r.selected[0]?.metrics).toMatchObject({ outstandingExcludedTasks: 1, accommodatesAllOutstanding: false })
    expect(r.selected[0]?.candidate.coversAllOutstanding).toBe(false)
  })
})

describe('FR-011 the acceptance check keeps invalid candidates out of the final selection', () => {
  const ctx = ctxOf(solo(), TUE)
  const mk = (id: string, date: string) => synth(ctx, { a: { blocks: [span(date, '09:00', '11:00')] } }, { id })
  const best = mk('best', '2026-12-02')
  const second = mk('second', '2026-12-03')
  const third = mk('third', '2026-12-04')

  it('an invalid top-ranked candidate does not prevent a valid lower-ranked one from being returned', () => {
    const r = selectProposals(ctx, [best, second, third], 0, { accept: (c) => c.id !== 'best' })
    expect(ids(r.selected)).toEqual(['second', 'third'])
    expect(r.rejected).toBe(1)
    expect(r.selected[0]?.rank).toBe(1)
    expect(r.selected[0]?.objective).toBe('best-overall')
    for (const s of r.selected) expect(s.candidate.validated).toBe(false)
  })

  it('scores and normalizes only the candidates that were accepted', () => {
    const all = selectProposals(ctx, [best, second, third], 0).scored
    const some = selectProposals(ctx, [best, second, third], 0, { accept: (c) => c.id !== 'best' }).scored
    expect(all.find((s) => s.candidate.id === 'best')).toBeDefined()
    expect(some.find((s) => s.candidate.id === 'best')).toBeUndefined()
  })

  it('rejecting everything yields no candidates', () => {
    const r = selectProposals(ctx, [best, second], 0, { accept: () => false })
    expect(r).toMatchObject({ tier: 'none', selected: [], rejected: 2 })
  })
})
