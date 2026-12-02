import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import type { AppSnapshot, Id, TimeWindow } from '../../model/types'
import { buildContext } from '../context'
import { analyzeFeasibility } from '../relax'
import type { FeasibilityAnalysis, FeasibilityDiagnostic, ScheduleRequest } from '../types'

const KEEP: ScheduleRequest = { mode: 'keep' }
const REORG: ScheduleRequest = { mode: 'reorganize' }
const TUE = clock('2026-12-01', '09:00')

function analyze(s: AppSnapshot, now = TUE, request: ScheduleRequest = KEEP): FeasibilityAnalysis {
  const ctx = buildContext(s, now, request)
  if (!ctx.ok) throw new Error(JSON.stringify(ctx.error))
  return analyzeFeasibility(ctx.value)
}
/** Wednesday 2026-12-02 only (weekday 3). */
const wed = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const diags = (a: FeasibilityAnalysis, code: FeasibilityDiagnostic['code']) => a.diagnostics.filter((d) => d.code === code)
const only = (a: FeasibilityAnalysis, id: Id) => a.tasks.find((t) => t.taskId === id)
const wedTask = (id: string, minutes: number, windows: TimeWindow[], over = {}) =>
  makeTask(id, { durationMinutes: minutes, deadline: at('2026-12-02', '23:00'), preferredWindows: windows, ...over })

describe('FR-011 relaxed feasibility: statuses never claim feasibility', () => {
  it('reports nothing to schedule for an empty workload', () => {
    const a = analyze(baseSnapshot())
    expect(a).toMatchObject({ nothingToSchedule: true, status: 'unknown', tasks: [], diagnostics: [] })
    expect(a.batch.demandMinutes).toBe(0)
  })

  it('a fully feasible relaxed workload is "unknown", never feasible-found, and has no proofs', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 120, [wed('09:00', '17:00')]), wedTask('b', 120, [wed('09:00', '17:00')], { allowSplit: true })] })
    const a = analyze(s)
    expect(a.status).toBe('unknown')
    expect(a.provenBy).toEqual([])
    expect(a.diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
    expect(a.batch.amongFeasible.deficitMinutes).toBe(0)
    expect(a.batch.amongFeasible.critical).toBeNull()
    expect(a.batch.coverageUpperBoundMinutes).toBe(240)
    expect(a.batch.unavoidableShortfallMinutes).toBe(0)
    expect(JSON.stringify(a)).not.toContain('feasible-found')
  })
})

describe('FR-011 proven joint infeasibility (shared time is never counted twice)', () => {
  it('proves insufficient total capacity for competing tasks and names the competing set, not a victim', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 240, [wed('09:00', '13:00')]), wedTask('b', 240, [wed('09:00', '13:00')])] })
    const a = analyze(s)
    expect(a.status).toBe('infeasible-proven')
    expect(a.provenBy).toEqual(['batch'])
    expect(a.batch.amongFeasible).toMatchObject({ demandMinutes: 480, relaxedMaxMinutes: 240, deficitMinutes: 240 })
    expect(a.batch.amongFeasible.critical).toEqual({ taskIds: ['a', 'b'], demandMinutes: 480, capacityMinutes: 240, deficitMinutes: 240 })
    const competing = diags(a, 'competing-tasks')
    expect(competing).toHaveLength(1)
    expect(competing[0]).toMatchObject({ certainty: 'proven', taskIds: ['a', 'b'], details: { demandMinutes: 480, capacityMinutes: 240, deficitMinutes: 240 } })
    // Neither task is claimed individually impossible.
    expect(a.diagnostics.filter((d) => d.taskIds.length === 1 && d.certainty === 'proven')).toEqual([])
    expect(a.tasks.every((t) => t.status === 'unknown')).toBe(true)
  })

  it('gives a partial-schedule bound instead of blocking: coverage upper bound and unavoidable shortfall', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 240, [wed('09:00', '13:00')]), wedTask('b', 240, [wed('09:00', '13:00')])] })
    const a = analyze(s)
    expect(a.batch.coverageUpperBoundMinutes).toBe(240)
    expect(a.batch.unavoidableShortfallMinutes).toBe(240)
    expect(a.tasks.map((t) => t.maxPossibleMinutes)).toEqual([240, 240])
  })

  it('proves a conflict from task-specific windows even though total capacity is ample', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [
        wedTask('a', 120, [wed('09:00', '11:00')], { deadline: at('2026-12-02', '11:00') }),
        wedTask('b', 120, [wed('09:00', '11:00')], { deadline: at('2026-12-02', '11:00') }),
        makeTask('c', { durationMinutes: 60, deadline: at('2026-12-03', '12:00') }),
      ],
    })
    const a = analyze(s)
    expect(a.status).toBe('infeasible-proven')
    expect(a.batch.amongFeasible.critical).toEqual({ taskIds: ['a', 'b'], demandMinutes: 240, capacityMinutes: 120, deficitMinutes: 120 })
    expect(a.batch.coverageUpperBoundMinutes).toBe(120 + 60)
    expect(a.batch.unavoidableShortfallMinutes).toBe(120)
  })

  it('treats a high-priority task and a more time-constrained low-priority task jointly, independent of priority', () => {
    const make = (hp: 'high' | 'low', lp: 'high' | 'low') =>
      withItems(baseSnapshot(), { tasks: [wedTask('h', 360, [wed('09:00', '17:00')], { priority: hp }), wedTask('l', 180, [wed('09:00', '12:00')], { priority: lp })] })
    const a = analyze(make('high', 'low'))
    expect(a.batch.amongFeasible.critical).toEqual({ taskIds: ['h', 'l'], demandMinutes: 540, capacityMinutes: 480, deficitMinutes: 60 })
    expect(a.diagnostics.filter((d) => d.taskIds.length === 1 && d.certainty === 'proven')).toEqual([])
    const swapped = analyze(make('low', 'high'))
    expect(swapped.diagnostics).toEqual(a.diagnostics)
    expect(swapped.batch).toEqual(a.batch)
  })

  it('separates the competition among individually feasible tasks from a task that is impossible alone', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('alone', 600, [wed('09:00', '11:00')], { allowSplit: true }), wedTask('a', 120, [wed('13:00', '16:00')]), wedTask('b', 180, [wed('13:00', '16:00')])],
    })
    const a = analyze(s)
    expect(only(a, 'alone')?.status).toBe('infeasible-proven')
    expect(a.batch.individuallyProvenTaskIds).toEqual(['alone'])
    expect(a.batch.amongFeasible.taskIds).toEqual(['a', 'b'])
    expect(a.batch.amongFeasible.critical?.taskIds).toEqual(['a', 'b'])
    expect(a.provenBy).toEqual(['task', 'batch'])
  })

  it('does not report a joint conflict when only an individually impossible task causes the shortfall', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('alone', 600, [wed('09:00', '11:00')], { allowSplit: true }), wedTask('fine', 60, [wed('13:00', '15:00')])] })
    const a = analyze(s)
    expect(a.provenBy).toEqual(['task'])
    expect(a.batch.amongFeasible.deficitMinutes).toBe(0)
    expect(diags(a, 'competing-tasks')).toEqual([])
    expect(a.batch.coverageUpperBoundMinutes).toBe(120 + 60)
  })
})

describe('FR-011 individual proofs (minute-exact necessary conditions)', () => {
  it('proves insufficient total time and no usable time', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('short', 180, [wed('09:00', '11:00')]), wedTask('none', 60, [{ daysOfWeek: [6], startTime: '09:00', endTime: '10:00' }], { deadline: at('2026-12-03', '10:00') })] })
    const a = analyze(s)
    expect(diags(a, 'insufficient-total-time')[0]).toMatchObject({ certainty: 'proven', taskIds: ['short'], details: { needMinutes: 180, usableMinutes: 120 } })
    expect(diags(a, 'no-usable-time')[0]).toMatchObject({ certainty: 'proven', taskIds: ['none'] })
    expect(only(a, 'short')).toMatchObject({ status: 'infeasible-proven', maxPossibleMinutes: 0 })
  })

  it('treats a split task with insufficient total time as capped at its available minutes', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('s', 180, [wed('09:00', '11:00')], { allowSplit: true })] })
    expect(only(analyze(s), 's')?.maxPossibleMinutes).toBe(120)
  })

  it('proves insufficient uninterrupted time for a non-splittable task but not for a splittable one', () => {
    const windows = [wed('09:00', '11:00'), wed('13:00', '14:00')]
    const none = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 180, windows)] }))
    expect(diags(none, 'insufficient-uninterrupted-time')[0]).toMatchObject({ certainty: 'proven', taskIds: ['t'], details: { needMinutes: 180, longestRunMinutes: 120 } })
    expect(only(none, 't')?.maxPossibleMinutes).toBe(0)
    const split = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 180, windows, { allowSplit: true })] }))
    expect(split.diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
    expect(split.status).toBe('unknown')
  })

  it('handles several availability windows in one day', () => {
    const a = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 90, [wed('09:00', '10:00'), wed('14:00', '15:00')])] }))
    expect(diags(a, 'insufficient-uninterrupted-time')).toHaveLength(1)
    const ok = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 60, [wed('09:00', '10:00'), wed('14:00', '15:00')])] }))
    expect(ok.diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
  })

  it('proves sessions-too-short when free time exists only in fragments below the minimum session', () => {
    const windows = [wed('09:00', '09:45'), wed('11:00', '11:45'), wed('14:00', '14:45')]
    const a = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 120, windows, { allowSplit: true, minSessionMinutes: 60 })] }))
    expect(diags(a, 'sessions-too-short')[0]).toMatchObject({ certainty: 'proven', details: { needMinutes: 120, eligibleMinutes: 0, minSession: 60 } })
    expect(diags(a, 'insufficient-total-time')).toEqual([])
    const fine = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 120, windows, { allowSplit: true, minSessionMinutes: 30 })] }))
    expect(fine.diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
  })
})

describe('FR-012 session constraints use minute-exact conditions, not the 15-minute search discretization', () => {
  const split = (over: object, minutes: number) => analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', minutes, [wed('08:00', '20:00')], { allowSplit: true, ...over })] }))

  it('does NOT prove 100 minutes impossible with min 45 and max 50 (50 + 50 exists at minute granularity)', () => {
    const a = split({ minSessionMinutes: 45, maxSessionMinutes: 50 }, 100)
    expect(diags(a, 'incompatible-session-constraints')).toEqual([])
    expect(a.status).toBe('unknown')
  })

  it('proves 80 minutes impossible with min 45 and max 50 (no session count fits)', () => {
    const a = split({ minSessionMinutes: 45, maxSessionMinutes: 50 }, 80)
    expect(diags(a, 'incompatible-session-constraints')[0]).toMatchObject({ certainty: 'proven', taskIds: ['t'], details: { reason: 'no-distribution', needMinutes: 80, minSession: 45, maxSession: 50 } })
    expect(only(a, 't')?.maxPossibleMinutes).toBe(0)
  })

  it('proves a minimum above the maximum, and a maximum below a non-splittable need', () => {
    expect(diags(split({ minSessionMinutes: 90, maxSessionMinutes: 60 }, 240), 'incompatible-session-constraints')[0]?.details).toMatchObject({ reason: 'min-exceeds-max' })
    const one = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 120, [wed('08:00', '20:00')], { maxSessionMinutes: 60 })] }))
    expect(diags(one, 'incompatible-session-constraints')[0]?.details).toMatchObject({ reason: 'max-below-need' })
  })

  it('treats a need below the minimum as one session: fine alone, impossible if it exceeds the maximum', () => {
    expect(split({ minSessionMinutes: 30 }, 20).diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
    const a = split({ minSessionMinutes: 30, maxSessionMinutes: 15 }, 20)
    expect(diags(a, 'incompatible-session-constraints')[0]?.details).toMatchObject({ reason: 'max-below-need' })
  })

  it('accepts a distribution that exists at minute granularity even when it needs an odd length', () => {
    expect(split({ minSessionMinutes: 30, maxSessionMinutes: 40 }, 70).diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
  })
})

describe('AT-37 exact minutes and off-grid availability', () => {
  const free = (id: string, minutes: number, over = {}) =>
    withItems(baseSnapshot(), {
      tasks: [wedTask(id, minutes, [wed('10:00', '11:00')], over)],
      events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:05') })],
    })

  it('uses exact minute capacity: 55 free minutes are not rounded away to 45 or 60', () => {
    const a = analyze(free('t', 55, { allowSplit: true, minSessionMinutes: 15 }))
    expect(only(a, 't')?.usableMinutes).toBe(55)
    expect(diags(a, 'insufficient-total-time')).toEqual([])
    expect(a.status).toBe('unknown')
  })

  it('proves a contiguous need impossible because the first grid point is 10:15 (45 minutes left to 11:00)', () => {
    expect(diags(analyze(free('t', 50)), 'insufficient-uninterrupted-time')[0]?.details).toMatchObject({ needMinutes: 50, longestRunMinutes: 45 })
    expect(analyze(free('t', 45)).diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
  })

  it('keeps exact, non-multiple-of-15 needs: 7 minutes fit in 7, 8 do not', () => {
    const w = (minutes: number) => analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', minutes, [wed('10:00', '10:07')])] }))
    expect(w(7).diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
    expect(diags(w(8), 'insufficient-total-time')).toHaveLength(1)
  })
})

describe('FR-013 Keep and Reorganize modes and previously allocated work', () => {
  const task = (over = {}) => wedTask('t', 240, [wed('09:00', '13:00')], { allowSplit: true, ...over })
  const blockedByOwn = withItems(baseSnapshot(), { tasks: [task()], blocks: [makeBlock('b', 't', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))] })

  it('Keep schedules only the remaining need around the existing block', () => {
    const a = analyze(blockedByOwn)
    expect(only(a, 't')).toMatchObject({ targetMinutes: 120, previouslyAllocatedMinutes: 120, usableMinutes: 120 })
    expect(a.diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
  })

  it('Reorganize re-allocates the whole task, with the block movable and counted once', () => {
    const a = analyze(blockedByOwn, TUE, REORG)
    expect(only(a, 't')).toMatchObject({ targetMinutes: 240, previouslyAllocatedMinutes: 120, usableMinutes: 240 })
    expect(a.diagnostics.filter((d) => d.certainty === 'proven')).toEqual([])
  })

  it('proves the shortfall in both modes when the window is too small, reporting the previous allocation', () => {
    const tight = withItems(baseSnapshot(), { tasks: [wedTask('t', 240, [wed('09:00', '12:00')], { allowSplit: true })], blocks: [makeBlock('b', 't', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))] })
    const keep = analyze(tight)
    expect(diags(keep, 'insufficient-total-time')[0]?.details).toMatchObject({ needMinutes: 120, usableMinutes: 60 })
    const reorg = analyze(tight, TUE, REORG)
    expect(diags(reorg, 'insufficient-total-time')[0]?.details).toMatchObject({ needMinutes: 240, usableMinutes: 180 })
    expect(only(reorg, 't')?.previouslyAllocatedMinutes).toBe(120)
  })

  it('subtracts past (preserved) blocks from the need in both modes without double counting', () => {
    const s = withItems(baseSnapshot(), { tasks: [task()], blocks: [makeBlock('past', 't', at('2026-11-30', '09:00'), at('2026-11-30', '11:00'))] })
    for (const request of [KEEP, REORG]) expect(only(analyze(s, TUE, request), 't')).toMatchObject({ targetMinutes: 120, previouslyAllocatedMinutes: 120 })
  })

  it('includes a fully allocated task in the competition only in Reorganize mode', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('a', 120, [wed('09:00', '13:00')], { allowSplit: true }), wedTask('b', 120, [wed('09:00', '13:00')], { allowSplit: true }), wedTask('c', 120, [wed('09:00', '13:00')], { allowSplit: true })],
      blocks: [makeBlock('ba', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))],
    })
    expect(analyze(s).batch.amongFeasible.critical?.taskIds).toEqual(['b', 'c'])
    expect(analyze(s, TUE, REORG).batch.amongFeasible.critical?.taskIds).toEqual(['a', 'b', 'c'])
  })

  it('makes no contiguity claim for a non-splittable task that already has several movable blocks', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('t', 120, [wed('09:00', '10:00'), wed('11:00', '12:00')])],
      blocks: [makeBlock('x', 't', at('2026-12-02', '09:00'), at('2026-12-02', '10:00')), makeBlock('y', 't', at('2026-12-02', '11:00'), at('2026-12-02', '12:00'))],
    })
    expect(diags(analyze(s, TUE, REORG), 'insufficient-uninterrupted-time')).toEqual([])
  })
})

describe('SPEC §4.2 hidden commitments, expired deadlines and horizon', () => {
  it('counts hidden calendar events as busy for the proof', () => {
    const base = withItems(baseSnapshot(), { tasks: [wedTask('t', 120, [wed('09:00', '12:00')])], events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '12:00') })] })
    const hidden = { ...base, preferences: { ...base.preferences, visibleCalendarIds: [] } }
    for (const s of [base, hidden]) expect(diags(analyze(s), 'insufficient-total-time')[0]?.details).toMatchObject({ usableMinutes: 60 })
  })

  it('reports an expired deadline as proven and keeps it out of the competition', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('late', { deadline: at('2026-12-01', '08:00') }), wedTask('ok', 60, [wed('09:00', '12:00')])] })
    const a = analyze(s)
    expect(diags(a, 'deadline-passed')).toEqual([{ code: 'deadline-passed', certainty: 'proven', taskIds: ['late'] }])
    expect(a.excluded).toEqual([{ taskId: 'late', reason: 'deadline-passed' }])
    expect(a.tasks.map((t) => t.taskId)).toEqual(['ok'])
  })

  it('never proves a task beyond the horizon impossible, and says it was not analyzed', () => {
    const window: TimeWindow = { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '10:00', startDate: '2027-07-01' }
    const beyond = withItems(baseSnapshot(), { tasks: [makeTask('far', { durationMinutes: 60, deadline: at('2027-12-31', '10:00'), preferredWindows: [window] })] })
    const a = analyze(beyond)
    expect(a.status).toBe('unknown')
    expect(only(a, 'far')).toMatchObject({ horizonLimited: true, status: 'unknown', usableMinutes: 0 })
    expect(diags(a, 'beyond-horizon')[0]).toMatchObject({ certainty: 'not-analyzed', taskIds: ['far'] })
    expect(diags(a, 'no-usable-time')).toEqual([])
    expect(a.batch.outsideHorizonTaskIds).toEqual(['far'])
    // The same window with a deadline inside the horizon IS proven impossible.
    const inside = withItems(baseSnapshot(), { tasks: [makeTask('near', { durationMinutes: 60, deadline: at('2027-03-01', '10:00'), preferredWindows: [window] })] })
    expect(diags(analyze(inside), 'no-usable-time')[0]).toMatchObject({ certainty: 'proven', taskIds: ['near'] })
  })

  it('still proves competition among in-horizon tasks while a horizon-limited task is left out of the flow', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('a', 240, [wed('09:00', '13:00')]), wedTask('b', 240, [wed('09:00', '13:00')]), makeTask('far', { durationMinutes: 600, deadline: at('2027-12-31', '10:00') })],
    })
    const a = analyze(s)
    expect(a.batch.amongFeasible.critical?.taskIds).toEqual(['a', 'b'])
    expect(a.batch.outsideHorizonTaskIds).toEqual(['far'])
    expect(a.batch.modelledTaskIds).toEqual(['a', 'b'])
  })
})

describe('AT-36 diagnostics separate proven facts from heuristic explanations', () => {
  it('flags tight supply as a heuristic only, never as a proof', () => {
    const a = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 180, [wed('09:00', '12:20')], { allowSplit: true })] }))
    const tight = diags(a, 'tight-supply')
    expect(tight).toHaveLength(1)
    expect(tight[0]).toMatchObject({ certainty: 'heuristic', taskIds: ['t'] })
    expect(a.status).toBe('unknown')
    const roomy = analyze(withItems(baseSnapshot(), { tasks: [wedTask('t', 60, [wed('09:00', '17:00')], { allowSplit: true })] }))
    expect(diags(roomy, 'tight-supply')).toEqual([])
  })

  it('uses only the documented certainty values and codes', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 240, [wed('09:00', '13:00')]), wedTask('b', 240, [wed('09:00', '13:00')]), makeTask('late', { deadline: at('2026-12-01', '08:00') })] })
    for (const d of analyze(s).diagnostics) {
      expect(['proven', 'heuristic', 'not-analyzed']).toContain(d.certainty)
      expect(d.taskIds.length).toBeGreaterThan(0)
      if (d.certainty === 'heuristic') expect(d.code).toBe('tight-supply')
    }
  })
})

describe('AT-38 determinism, scale and statistics', () => {
  it('is deterministic and independent of the order tasks are stored in', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 240, [wed('09:00', '13:00')]), wedTask('b', 240, [wed('09:00', '13:00')]), wedTask('c', 60, [wed('15:00', '17:00')])] })
    const reversed = { ...s, flexibleTasks: [...s.flexibleTasks].reverse() }
    expect(JSON.stringify(analyze(s))).toBe(JSON.stringify(analyze(s)))
    expect(JSON.stringify(analyze(reversed))).toBe(JSON.stringify(analyze(s)))
  })

  it('does not mutate the context or the snapshot', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 240, [wed('09:00', '13:00')])] })
    const ctx = buildContext(s, TUE, KEEP)
    if (!ctx.ok) throw new Error('context')
    const before = JSON.stringify(ctx.value)
    analyzeFeasibility(ctx.value)
    expect(JSON.stringify(ctx.value)).toBe(before)
  })

  it('analyzes the study fixture and reports graph statistics', () => {
    const a = analyze(buildDemoSnapshot(), clock('2026-11-30', '06:00'))
    expect(a.status).toBe('unknown')
    expect(a.batch.demandMinutes).toBe(180 + 180 + 60 + 120)
    expect(a.batch.coverageUpperBoundMinutes).toBe(540)
    expect(a.stats.elementaryIntervals).toBeGreaterThan(0)
    expect(a.stats.edges).toBeGreaterThan(0)
  })

  it('handles 60 tasks across the 182-day horizon with dense events quickly', () => {
    const events = Array.from({ length: 150 }, (_, i) => {
      const day = new Date(Date.parse('2026-12-02T00:00:00Z') + i * 86_400_000 * 1.2).toISOString().slice(0, 10)
      return makeEvent(`e${String(i)}`, { start: at(day, '10:00'), end: at(day, '12:00') })
    })
    const tasks = Array.from({ length: 60 }, (_, i) => makeTask(`t${String(i).padStart(2, '0')}`, { durationMinutes: 120, allowSplit: i % 2 === 0, deadline: at('2027-05-01', '17:00') }))
    const started = performance.now()
    const a = analyze(withItems(baseSnapshot(), { tasks, events }), TUE)
    const elapsed = performance.now() - started
    expect(a.tasks).toHaveLength(60)
    expect(a.stats.flowRuns).toBe(2)
    expect(elapsed).toBeLessThan(5000)
  })
})
