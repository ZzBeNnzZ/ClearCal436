import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import { SCHEDULING } from '../constants'
import { analyzeCandidate } from '../scoring'
import { ctxOf, scoreAll, synth } from './synthetic'

const TUE = clock('2026-12-01', '09:00')
const d = (date: string, time: string) => at(date, time)
const span = (date: string, from: string, to: string): [string, string] => [d(date, from), d(date, to)]

/** a: 120 minutes, high, due Wed 17:00. b: 60 minutes, low, due Thu 17:00. Default windows (07:00 to midnight). */
const two = () =>
  withItems(baseSnapshot(), {
    tasks: [
      makeTask('a', { durationMinutes: 120, allowSplit: true, priority: 'high', deadline: d('2026-12-02', '17:00') }),
      makeTask('b', { durationMinutes: 60, allowSplit: true, priority: 'low', deadline: d('2026-12-03', '17:00') }),
    ],
  })

describe('FR-011 candidate metrics are exposed and understandable', () => {
  const ctx = ctxOf(two(), TUE)
  const X = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:00', '12:00')] } })

  it('totals, task counts, sessions, days and daily load', () => {
    const m = analyzeCandidate(ctx, X, 0).metrics
    expect(m).toMatchObject({ scheduledMinutes: 180, unscheduledMinutes: 0, eligibleTasks: 2, fullyAccommodatedTasks: 2, proposedSessions: 2, totalSessions: 2, workingDaysUsed: 1 })
    expect(m.dailyLoad).toEqual([{ date: '2026-12-02', minutes: 180 }])
    expect(m.unscheduledByPriority).toEqual({ high: 0, medium: 0, low: 0, unlisted: 0 })
    expect(m.weightedUnscheduledMinutes).toBe(0)
  })

  it('completion time and margin to each deadline', () => {
    const m = analyzeCandidate(ctx, X, 0).metrics
    expect(m.completion).toEqual([
      { taskId: 'a', completesAt: d('2026-12-02', '11:00'), deadline: d('2026-12-02', '17:00'), marginMinutes: 360, status: 'complete' },
      { taskId: 'b', completesAt: d('2026-12-02', '12:00'), deadline: d('2026-12-03', '17:00'), marginMinutes: 29 * 60, status: 'complete' },
    ])
  })

  it('daily load is listed per local date in order, with a split task counted per day', () => {
    const c = synth(ctx, { a: { blocks: [span('2026-12-01', '10:00', '11:00'), span('2026-12-02', '10:00', '11:00')] }, b: { blocks: [span('2026-12-03', '10:00', '11:00')] } })
    const m = analyzeCandidate(ctx, c, 0).metrics
    expect(m.dailyLoad).toEqual([
      { date: '2026-12-01', minutes: 60 },
      { date: '2026-12-02', minutes: 60 },
      { date: '2026-12-03', minutes: 60 },
    ])
    expect(m.workingDaysUsed).toBe(3)
    expect(m.proposedSessions).toBe(3)
  })

  it('unscheduled minutes by priority and the priority-weighted total (high 4, medium 3, low 2, unlisted 1)', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [
        makeTask('h', { durationMinutes: 120, priority: 'high', deadline: d('2026-12-02', '17:00') }),
        makeTask('m', { durationMinutes: 30, priority: 'medium', deadline: d('2026-12-02', '17:00') }),
        makeTask('l', { durationMinutes: 60, priority: 'low', deadline: d('2026-12-02', '17:00') }),
        makeTask('u', { durationMinutes: 45, priority: 'unlisted', deadline: d('2026-12-02', '17:00') }),
      ],
    })
    const c4 = ctxOf(s, TUE)
    const partial = synth(c4, { h: { blocks: [span('2026-12-02', '09:00', '11:00')] }, m: { blocks: [span('2026-12-02', '11:00', '11:30')] } })
    const m = analyzeCandidate(c4, partial, 0).metrics
    expect(m.unscheduledByPriority).toEqual({ high: 0, medium: 0, low: 60, unlisted: 45 })
    expect(m.weightedUnscheduledMinutes).toBe(2 * 60 + 1 * 45)
    expect(m.scheduledMinutes).toBe(150)
    expect(m.unscheduledMinutes).toBe(105)
    expect(m.fullyAccommodatedTasks).toBe(2)
    expect(SCHEDULING.coverageWeight).toEqual({ high: 4, medium: 3, low: 2, unlisted: 1 })
    const none = synth(c4, { m: { blocks: [span('2026-12-02', '11:00', '11:30')] } })
    expect(analyzeCandidate(c4, none, 0).metrics.weightedUnscheduledMinutes).toBe(4 * 120 + 2 * 60 + 45)
  })

  it('never says all outstanding work is accommodated when excluded or overdue tasks remain', () => {
    const s = withItems(two(), { tasks: [makeTask('late', { deadline: d('2026-12-01', '08:00') })] })
    const c = ctxOf(s, TUE)
    const full = synth(c, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:00', '12:00')] } })
    expect(full.complete).toBe(true)
    const withOutstanding = analyzeCandidate(c, full, 1).metrics
    expect(withOutstanding).toMatchObject({ outstandingExcludedTasks: 1, accommodatesAllOutstanding: false })
    expect(analyzeCandidate(c, full, 0).metrics.accommodatesAllOutstanding).toBe(true)
    const partial = synth(c, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] } })
    expect(analyzeCandidate(c, partial, 0).metrics.accommodatesAllOutstanding).toBe(false)
  })

  it('is computed without validation: an invalid candidate is scored, not rejected, and stays unvalidated', () => {
    const bad = synth(ctx, { a: { blocks: [['2026-12-02T15:07:00.000Z', '2026-12-02T17:07:00.000Z']] }, b: { blocks: [['2026-12-02T16:00:00.000Z', '2026-12-02T17:00:00.000Z']] } })
    const scored = scoreAll(ctx, [bad])[0]
    expect(scored?.metrics.scheduledMinutes).toBe(180)
    expect(scored?.candidate.validated).toBe(false)
  })
})

describe('FR-011 approved score formulas', () => {
  const ctx = ctxOf(two(), TUE)
  const X = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:00', '12:00')] } })
  const raw = analyzeCandidate(ctx, X, 0).metrics.raw

  it('finish early: mean of (end - now) / (deadline - now), clamped to [0, 1]', () => {
    // a: 26 h / 32 h, b: 27 h / 56 h.
    expect(raw.early).toBeCloseTo((26 / 32 + 27 / 56) / 2, 10)
  })

  it('fewer interruptions: extra sessions plus 0.1 x distinct days', () => {
    expect(raw.fragmentation).toBeCloseTo(0 + 0.1 * 1, 10)
    const split = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '10:00'), span('2026-12-02', '13:00', '14:00')] }, b: { blocks: [span('2026-12-03', '09:00', '10:00')] } })
    expect(analyzeCandidate(ctx, split, 0).metrics.raw.fragmentation).toBeCloseTo(1 + 0.1 * 2, 10)
  })

  it('balanced workload: standard deviation of daily minutes over the days that offer usable time', () => {
    // Tue, Wed and Thu have usable time. X loads 0, 180, 0.
    expect(raw.balance).toBeCloseTo(Math.sqrt(7200), 8)
    const even = synth(ctx, { a: { blocks: [span('2026-12-01', '10:00', '11:00'), span('2026-12-02', '10:00', '11:00')] }, b: { blocks: [span('2026-12-03', '10:00', '11:00')] } })
    expect(analyzeCandidate(ctx, even, 0).metrics.raw.balance).toBeCloseTo(0, 10)
  })

  it('breathing room: blocks closer than 15 minutes to another block or busy time, plus 2 per hour above 6 hours a day', () => {
    // In X, a and b touch each other: both count.
    expect(raw.breathing).toBe(2)
    const gap = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:15', '12:15')] } })
    expect(analyzeCandidate(ctx, gap, 0).metrics.raw.breathing).toBe(0)
    const near = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:14', '12:14')] } })
    expect(analyzeCandidate(ctx, near, 0).metrics.raw.breathing).toBe(2)
    const big = withItems(baseSnapshot(), { tasks: [makeTask('big', { durationMinutes: 480, allowSplit: true, deadline: d('2026-12-02', '23:00') })] })
    const c = ctxOf(big, TUE)
    const day = synth(c, { big: { blocks: [span('2026-12-02', '08:00', '12:00'), span('2026-12-02', '13:00', '17:00')] } })
    // 8 h in one day: 2 h above the cap; the two sessions are an hour apart.
    expect(analyzeCandidate(c, day, 0).metrics.raw.breathing).toBeCloseTo(2 * 2, 10)
  })

  it('busy time counts like another block for breathing room', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('t', { durationMinutes: 120, deadline: d('2026-12-02', '17:00') })], events: [makeEvent('ev', { start: d('2026-12-02', '11:00'), end: d('2026-12-02', '12:00') })] })
    const c = ctxOf(s, TUE)
    const touching = synth(c, { t: { blocks: [span('2026-12-02', '09:00', '11:00')] } })
    const clear = synth(c, { t: { blocks: [span('2026-12-02', '08:30', '10:30')] } })
    expect(analyzeCandidate(c, touching, 0).metrics.raw.breathing).toBe(1)
    expect(analyzeCandidate(c, clear, 0).metrics.raw.breathing).toBe(0)
  })

  it('change is null in Keep mode', () => {
    expect(raw.change).toBeNull()
  })
})

describe('FR-011 normalized components and the composite', () => {
  const ctx = ctxOf(two(), TUE)
  const X = synth(ctx, { a: { blocks: [span('2026-12-02', '09:00', '11:00')] }, b: { blocks: [span('2026-12-02', '11:00', '12:00')] } })
  const Y = synth(ctx, { a: { blocks: [span('2026-12-01', '10:00', '11:00'), span('2026-12-02', '10:00', '11:00')] }, b: { blocks: [span('2026-12-03', '10:00', '11:00')] } })
  const Z = synth(ctx, { a: { blocks: [span('2026-12-02', '15:00', '17:00')] }, b: { blocks: [span('2026-12-03', '16:00', '17:00')] } })

  it('scales each metric to 0..1 across the compared candidates and combines them with the centralized weights', () => {
    const scored = scoreAll(ctx, [X, Y, Z])
    const w = SCHEDULING.scoring.compositeWeights
    for (const s of scored) {
      for (const v of [s.components.early, s.components.fragmentation, s.components.balance, s.components.breathing]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
      expect(s.composite).toBeCloseTo(w.early * s.components.early + w.fragmentation * s.components.fragmentation + w.balance * s.components.balance + w.breathingRoom * s.components.breathing, 10)
      expect(s.components.change).toBeNull()
    }
    const earlyValues = scored.map((s) => s.components.early)
    expect(Math.min(...earlyValues)).toBe(0)
    expect(Math.max(...earlyValues)).toBe(1)
  })

  it('treats a metric on which all candidates are equal as 0, so it cannot decide anything', () => {
    const [only] = scoreAll(ctx, [X])
    expect(only?.components).toEqual({ early: 0, fragmentation: 0, balance: 0, breathing: 0, change: null })
    expect(only?.composite).toBe(0)
  })

  it('each objective prefers the intended schedule', () => {
    const [x, y, z] = scoreAll(ctx, [X, Y, Z]) as [ReturnType<typeof scoreAll>[number], ReturnType<typeof scoreAll>[number], ReturnType<typeof scoreAll>[number]]
    // Finish early: X ends earliest (Wed noon), Z latest.
    expect(x.components.early).toBeLessThan(z.components.early)
    // Fewer interruptions: X has one session each, Y splits a over two days.
    expect(x.components.fragmentation).toBeLessThan(y.components.fragmentation)
    // Balanced workload: Y spreads 60/60/60, X concentrates 180 on one day.
    expect(y.components.balance).toBeLessThan(x.components.balance)
    // More breathing room: X's two blocks touch, Y and Z leave space.
    expect(y.components.breathing).toBeLessThan(x.components.breathing)
    expect(z.components.breathing).toBeLessThan(x.components.breathing)
  })

  it('is deterministic and independent of the order of the candidates', () => {
    const a = scoreAll(ctx, [X, Y, Z])
    const b = scoreAll(ctx, [Z, X, Y])
    const byId = (list: typeof a) => Object.fromEntries(list.map((s) => [s.candidate.id, s.composite]))
    expect(byId(a)).toEqual(byId(b))
  })
})

describe('FR-013 Reorganize: preserved work, existing blocks and the least-changes metric', () => {
  const s = () =>
    withItems(baseSnapshot(), {
      tasks: [makeTask('t', { durationMinutes: 180, allowSplit: true, deadline: d('2026-12-03', '17:00') })],
      blocks: [makeBlock('past', 't', d('2026-11-30', '09:00'), d('2026-11-30', '10:00')), makeBlock('x', 't', d('2026-12-02', '09:00'), d('2026-12-02', '10:00')), makeBlock('y', 't', d('2026-12-02', '11:00'), d('2026-12-02', '12:00'))],
    })
  const ctx = ctxOf(s(), TUE, 'reorganize')
  const K = synth(ctx, { t: { retained: ['x', 'y'] } })
  const M = synth(ctx, { t: { blocks: [span('2026-12-03', '09:00', '11:00')] } })
  const R = synth(ctx, { t: { retained: ['x'], blocks: [span('2026-12-02', '13:00', '14:00')] } })

  it('counts existing blocks kept, moved and replaced, and the allocation preserved', () => {
    const k = analyzeCandidate(ctx, K, 0).metrics
    const m = analyzeCandidate(ctx, M, 0).metrics
    const r = analyzeCandidate(ctx, R, 0).metrics
    expect(k.existingBlocks).toEqual({ kept: 2, moved: 0, replaced: 0, flagged: 0 })
    expect(m.existingBlocks).toEqual({ kept: 0, moved: 1, replaced: 1, flagged: 0 })
    expect(r.existingBlocks).toEqual({ kept: 1, moved: 1, replaced: 0, flagged: 0 })
    // The past hour stays, plus whatever is retained.
    expect([k.preservedMinutes, m.preservedMinutes, r.preservedMinutes]).toEqual([180, 60, 120])
    expect(k.proposedSessions).toBe(0)
    expect(k.totalSessions).toBe(2)
    expect(r.proposedSessions).toBe(1)
    expect(r.totalSessions).toBe(2)
    expect(m.fullyAccommodatedTasks).toBe(1)
  })

  it('least changes: blocks not kept plus displacement hours / 168', () => {
    expect(analyzeCandidate(ctx, K, 0).metrics.raw.change).toBe(0)
    // Both existing blocks are replaced by one session on Thursday 09:00, 22 hours after the nearest old start (Wed 11:00): 2 + 22 / 168.
    expect(analyzeCandidate(ctx, M, 0).metrics.raw.change).toBeCloseTo(2 + 22 / 168, 10)
    // x kept, y moved two hours (11:00 to 13:00): 1 + 2 / 168.
    expect(analyzeCandidate(ctx, R, 0).metrics.raw.change).toBeCloseTo(1 + 2 / 168, 10)
    expect(analyzeCandidate(ctx, M, 0).metrics.displacementHours).toBeCloseTo(22, 10)
  })

  it('least changes ranks retaining everything first, and its weight enters the composite', () => {
    const [k, m, r] = scoreAll(ctx, [K, M, R]) as [ReturnType<typeof scoreAll>[number], ReturnType<typeof scoreAll>[number], ReturnType<typeof scoreAll>[number]]
    expect(k.components.change).toBe(0)
    expect(m.components.change).toBe(1)
    expect(r.components.change).toBeGreaterThan(0)
    expect(r.components.change).toBeLessThan(1)
    const w = SCHEDULING.scoring.compositeWeightsReorganize
    expect(m.composite).toBeCloseTo(w.early * m.components.early + w.fragmentation * m.components.fragmentation + w.balance * m.components.balance + w.breathingRoom * m.components.breathing + w.change * 1, 10)
  })
})
