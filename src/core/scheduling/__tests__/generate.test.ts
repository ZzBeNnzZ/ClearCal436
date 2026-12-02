import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems, ZONE } from '../../../test/builders'
import type { AppSnapshot, Id, TimeWindow } from '../../model/types'
import { generateCandidatesFor } from '../generate'
import type { GeneratedCandidate, GenerationOptions, GenerationResult, ScheduleRequest } from '../types'
import { checkCandidate } from './candidateChecker'

const KEEP: ScheduleRequest = { mode: 'keep' }
const REORG: ScheduleRequest = { mode: 'reorganize' }
const TUE = clock('2026-12-01', '09:00')
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const daily = (start: string, end: string): TimeWindow => ({ daysOfWeek: ALL_DAYS, startTime: start, endTime: end })
const wed = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const MIN = 60_000

function gen(s: AppSnapshot, now = TUE, request: ScheduleRequest = KEEP, options?: GenerationOptions): GenerationResult {
  const r = generateCandidatesFor(s, now, request, options)
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.value
}
const alloc = (c: GeneratedCandidate, id: Id) => {
  const a = c.allocations.find((x) => x.taskId === id)
  if (!a) throw new Error(`no allocation for ${id}`)
  return a
}
const times = (c: GeneratedCandidate, id: Id) => alloc(c, id).newBlocks.map((b) => [b.start, b.end])
const minutes = (c: GeneratedCandidate, id: Id) => alloc(c, id).newBlocks.reduce((t, b) => t + (Date.parse(b.end) - Date.parse(b.start)) / MIN, 0)
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: ZONE })
const complete = (r: GenerationResult) => r.candidates.filter((c) => c.complete)
function expectAllValid(s: AppSnapshot, r: GenerationResult, now = TUE, mode: 'keep' | 'reorganize' = 'keep') {
  for (const c of r.candidates) expect(checkCandidate(s, now, c, { mode }), `${c.strategy}/${c.ordering}`).toEqual([])
}
const wedTask = (id: string, minutesNeeded: number, windows: TimeWindow[], over = {}) =>
  makeTask(id, { durationMinutes: minutesNeeded, deadline: at('2026-12-02', '23:00'), preferredWindows: windows, ...over })

describe('FR-011 / FR-012 long tasks are distributed over several days', () => {
  const busyDays = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((d, i) => makeEvent(`e${String(i)}`, { start: at(d, '10:00'), end: at(d, '15:00') }))
  const long = (over = {}) => makeTask('long', { durationMinutes: 480, allowSplit: true, deadline: at('2026-12-04', '17:00'), preferredWindows: [daily('09:00', '17:00')], ...over })

  it('spreads an eight-hour task over at least three days when only 3 hours are free each day', () => {
    const s = withItems(baseSnapshot(), { tasks: [long()], events: busyDays })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) {
      expect(minutes(c, 'long')).toBe(480)
      expect(alloc(c, 'long').newBlocks.length).toBeGreaterThanOrEqual(3)
      expect(new Set(alloc(c, 'long').newBlocks.map((b) => dayOf(b.start))).size).toBeGreaterThanOrEqual(3)
      for (const b of alloc(c, 'long').newBlocks) expect((Date.parse(b.end) - Date.parse(b.start)) / MIN).toBeGreaterThanOrEqual(30)
    }
    expectAllValid(s, r)
  })

  it('explores both one continuous eight-hour session and split sessions when both are feasible', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('long', { durationMinutes: 480, allowSplit: true, deadline: at('2026-12-04', '20:00'), preferredWindows: [daily('08:00', '20:00')] })] })
    const r = gen(s)
    const counts = complete(r).map((c) => alloc(c, 'long').newBlocks.length)
    expect(counts).toContain(1)
    expect(Math.max(...counts)).toBeGreaterThan(1)
    const continuous = complete(r).find((c) => alloc(c, 'long').newBlocks.length === 1)
    expect(continuous && minutes(continuous, 'long')).toBe(480)
    expect(complete(r).find((c) => c.strategy === 'compact')?.allocations[0]?.newBlocks).toHaveLength(1)
    expect((complete(r).find((c) => c.strategy === 'balanced')?.allocations[0]?.newBlocks.length ?? 0)).toBeGreaterThan(1)
    expectAllValid(s, r)
  })

  it('never splits a task that does not allow it, even when many days are free', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('solid', { durationMinutes: 480, allowSplit: false, deadline: at('2026-12-04', '20:00'), preferredWindows: [daily('08:00', '20:00')] })] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of r.candidates) expect(alloc(c, 'solid').newBlocks.length).toBeLessThanOrEqual(1)
    expectAllValid(s, r)
  })
})

describe('FR-012 uninterrupted time and competing windows', () => {
  it('places a non-splittable task only in the free run that can hold it', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('solid', 180, [wed('09:00', '11:00'), wed('13:00', '16:00')])] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) expect(times(c, 'solid')).toEqual([[at('2026-12-02', '13:00'), at('2026-12-02', '16:00')]])
    expectAllValid(s, r)
  })

  it('finds nothing for a need that no run can hold, and does not call that proof', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('big', 240, [wed('09:00', '11:00'), wed('13:00', '16:00')])] })
    const r = gen(s)
    expect(r.kind).toBe('none-found')
    expect(r.candidates).toEqual([])
    expect(r.analysis.status).toBe('infeasible-proven')
    expect(r.claims).toEqual({ feasibleFound: false, infeasibleProven: true })
  })

  it('schedules several tasks competing for limited windows exactly', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 120, [wed('09:00', '13:00')]), wedTask('b', 60, [wed('09:00', '10:00')]), wedTask('c', 60, [wed('12:00', '13:00')])] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) {
      expect(times(c, 'b')).toEqual([[at('2026-12-02', '09:00'), at('2026-12-02', '10:00')]])
      expect(times(c, 'c')).toEqual([[at('2026-12-02', '12:00'), at('2026-12-02', '13:00')]])
      expect(times(c, 'a')).toEqual([[at('2026-12-02', '10:00'), at('2026-12-02', '12:00')]])
    }
    expectAllValid(s, r)
  })
})

describe('FR-011 backtracking and constraint-driven ordering', () => {
  const tight = () =>
    withItems(baseSnapshot(), {
      tasks: [
        // A needs 90 in 09:00 to 11:30; B needs 60 in 10:00 to 11:30 and is the tighter (60/90 > 90/150), with the earlier deadline.
        wedTask('a', 90, [wed('09:00', '11:30')], { deadline: at('2026-12-02', '12:00') }),
        wedTask('b', 60, [wed('10:00', '11:30')], { deadline: at('2026-12-02', '11:30') }),
      ],
    })

  it('greedy placement alone fails: B at its earliest time leaves no room for A', () => {
    const r = gen(tight(), TUE, KEEP, { strategies: ['early'], limits: { maxDiscrepancy: 0 } })
    expect(complete(r)).toEqual([])
    expect(r.candidates.length).toBeGreaterThan(0)
    expect(r.candidates.every((c) => !c.complete)).toBe(true)
  })

  it('bounded backtracking tries B at its latest time and finds the complete schedule', () => {
    const s = tight()
    const r = gen(s, TUE, KEEP, { strategies: ['early'] })
    const found = complete(r)
    expect(found.length).toBeGreaterThan(0)
    expect(times(found[0] as GeneratedCandidate, 'b')).toEqual([[at('2026-12-02', '10:30'), at('2026-12-02', '11:30')]])
    expect(times(found[0] as GeneratedCandidate, 'a')).toEqual([[at('2026-12-02', '09:00'), at('2026-12-02', '10:30')]])
    expectAllValid(s, r)
  })

  it('schedules a lower-priority task first when its window is more constrained', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('h', 120, [wed('09:00', '17:00')], { priority: 'high', deadline: at('2026-12-02', '17:00') }), wedTask('l', 120, [wed('09:00', '11:00')], { priority: 'low', deadline: at('2026-12-02', '17:00') })],
    })
    const r = gen(s, TUE, KEEP, { strategies: ['early'], orderings: ['tightest-first'], limits: { maxDiscrepancy: 0 } })
    const found = complete(r)
    expect(found.length).toBeGreaterThan(0)
    expect((found[0] as GeneratedCandidate).decisionOrder).toEqual(['l', 'h'])
    expect(times(found[0] as GeneratedCandidate, 'l')).toEqual([[at('2026-12-02', '09:00'), at('2026-12-02', '11:00')]])
    expectAllValid(s, r)
  })
})

describe('AT-37 exact durations and session bounds', () => {
  it('keeps exact durations that are not multiples of 15, with off-grid end times and grid-aligned next starts', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('a', 50, [wed('10:00', '12:00')]), wedTask('b', 40, [wed('10:00', '12:00')])],
      events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:05') })],
    })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) {
      expect(minutes(c, 'a')).toBe(50)
      expect(minutes(c, 'b')).toBe(40)
    }
    expect(complete(r).some((c) => alloc(c, 'a').newBlocks.some((b) => Date.parse(b.end) % (15 * MIN) !== 0))).toBe(true)
    expectAllValid(s, r)
  })

  it('does not round a need up to fit: 55 minutes cannot start at the first grid point before 11:00', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('t', 55, [wed('10:00', '11:00')])], events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:05') })] })
    expect(gen(s).kind).toBe('none-found')
  })

  it('honors minimum and maximum session lengths', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('x', { durationMinutes: 300, allowSplit: true, minSessionMinutes: 60, maxSessionMinutes: 120, deadline: at('2026-12-04', '17:00'), preferredWindows: [daily('09:00', '17:00')] })] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) {
      const lengths = alloc(c, 'x').newBlocks.map((b) => (Date.parse(b.end) - Date.parse(b.start)) / MIN)
      expect(lengths.reduce((a, b) => a + b, 0)).toBe(300)
      for (const length of lengths) {
        expect(length).toBeGreaterThanOrEqual(60)
        expect(length).toBeLessThanOrEqual(120)
      }
      expect(lengths.length).toBeGreaterThanOrEqual(3)
    }
    expectAllValid(s, r)
  })

  it('never leaves a tiny final fragment', () => {
    for (const need of [70, 95, 130, 485]) {
      const s = withItems(baseSnapshot(), { tasks: [makeTask('y', { durationMinutes: need, allowSplit: true, deadline: at('2026-12-04', '17:00'), preferredWindows: [daily('09:00', '12:00')] })] })
      for (const c of gen(s).candidates) for (const b of alloc(c, 'y').newBlocks) expect((Date.parse(b.end) - Date.parse(b.start)) / MIN, `need ${String(need)}`).toBeGreaterThanOrEqual(30)
    }
  })

  it('schedules a need below the minimum as a single exact session', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('tiny', { durationMinutes: 20, allowSplit: true, deadline: at('2026-12-02', '17:00'), preferredWindows: [wed('09:00', '10:00')] })] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) expect(alloc(c, 'tiny').newBlocks.map((b) => (Date.parse(b.end) - Date.parse(b.start)) / MIN)).toEqual([20])
  })

  it('schedules two 50-minute sessions for a 100-minute task with a 45 to 50 minute session range', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('odd', 100, [wed('08:00', '20:00')], { allowSplit: true, minSessionMinutes: 45, maxSessionMinutes: 50 })] })
    const r = gen(s)
    expect(r.kind).toBe('candidates')
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) {
      expect(alloc(c, 'odd').newBlocks.map((b) => (Date.parse(b.end) - Date.parse(b.start)) / MIN)).toEqual([50, 50])
      for (const b of alloc(c, 'odd').newBlocks) expect(Date.parse(b.start) % (15 * MIN)).toBe(0)
    }
    expectAllValid(s, r)
  })

  it('fits sessions to free runs that are not quarter-hour lengths (47 and 53 minutes)', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('fit', 100, [wed('09:00', '09:47'), wed('10:00', '10:53')], { allowSplit: true, maxSessionMinutes: 60 })] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) expect(times(c, 'fit')).toEqual([[at('2026-12-02', '09:00'), at('2026-12-02', '09:47')], [at('2026-12-02', '10:00'), at('2026-12-02', '10:53')]])
    expectAllValid(s, r)
  })

  it('uses balanced non-quarter-hour sessions when the maximum forces three sessions', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('bal', { durationMinutes: 100, allowSplit: true, maxSessionMinutes: 40, deadline: at('2026-12-04', '17:00'), preferredWindows: [daily('09:00', '17:00')] })] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    const lengths = complete(r).map((c) => alloc(c, 'bal').newBlocks.map((b) => (Date.parse(b.end) - Date.parse(b.start)) / MIN).join('+'))
    expect(lengths).toContain('34+33+33')
    for (const c of complete(r)) for (const b of alloc(c, 'bal').newBlocks) expect((Date.parse(b.end) - Date.parse(b.start)) / MIN).toBeLessThanOrEqual(40)
    expectAllValid(s, r)
  })

  it('still finds nothing when no whole-minute distribution exists, and that is proof', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('none', 80, [wed('08:00', '20:00')], { allowSplit: true, minSessionMinutes: 45, maxSessionMinutes: 50 })] })
    const r = gen(s)
    expect(r.kind).toBe('none-found')
    expect(r.analysis.status).toBe('infeasible-proven')
  })
})

describe('AT-36 partial candidates', () => {
  it('returns partial candidates with unscheduled work when two non-splittable tasks cannot both fit', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('a', 240, [wed('09:00', '13:00')]), wedTask('b', 240, [wed('09:00', '13:00')])] })
    const r = gen(s)
    expect(r.kind).toBe('candidates')
    expect(complete(r)).toEqual([])
    const scheduled = new Set(r.candidates.map((c) => c.allocations.filter((a) => a.status === 'complete').map((a) => a.taskId).join(',')))
    expect(scheduled).toEqual(new Set(['a', 'b']))
    for (const c of r.candidates) {
      expect(c.complete).toBe(false)
      expect(c.allocations.filter((a) => a.status === 'none')).toHaveLength(1)
      expect(c.allocations.find((a) => a.status === 'none')?.unscheduledMinutes).toBe(240)
      expect(c.unscheduledTaskIds).toHaveLength(1)
    }
    expect(r.claims.infeasibleProven).toBe(true)
    expectAllValid(s, r)
  })

  it('places as much of a splittable task as fits as a partial candidate', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('s', 300, [wed('09:00', '13:00')], { allowSplit: true })] })
    const r = gen(s)
    expect(r.candidates.length).toBeGreaterThan(0)
    expect(complete(r)).toEqual([])
    const best = Math.max(...r.candidates.map((c) => alloc(c, 's').placedMinutes))
    expect(best).toBe(240)
    expect(r.candidates.find((c) => alloc(c, 's').placedMinutes === 240) && alloc(r.candidates.find((c) => alloc(c, 's').placedMinutes === 240) as GeneratedCandidate, 's').unscheduledMinutes).toBe(60)
    expectAllValid(s, r)
  })

  it('a failed complete search does not stop partial candidates (and complete candidates are not fabricated)', () => {
    const s = withItems(baseSnapshot(), { tasks: [wedTask('alone', 600, [wed('09:00', '11:00')], { allowSplit: true }), wedTask('fine', 60, [wed('13:00', '15:00')])] })
    const r = gen(s)
    expect(complete(r)).toEqual([])
    expect(r.candidates.some((c) => alloc(c, 'fine').status === 'complete')).toBe(true)
    expect(r.analysis.provenBy).toContain('task')
  })
})

describe('FR-013 Keep versus Reorganize', () => {
  const crowded = () =>
    withItems(baseSnapshot(), {
      tasks: [wedTask('a', 120, [wed('09:00', '13:00')]), wedTask('b', 120, [wed('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '10:00'), at('2026-12-02', '12:00'))],
    })

  it('Keep never moves the existing block, so the second task has no room', () => {
    const r = gen(crowded())
    expect(r.kind).toBe('none-found')
    expect(r.excluded).toEqual([{ taskId: 'a', reason: 'nothing-remaining' }])
  })

  it('Reorganize moves the existing flexible block so both tasks fit', () => {
    const s = crowded()
    const r = gen(s, TUE, REORG)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) {
      expect(alloc(c, 'a').newBlocks).toHaveLength(1)
      expect(alloc(c, 'a').retainedBlockIds).toEqual([])
      expect(alloc(c, 'b').newBlocks).toHaveLength(1)
      const spans = [times(c, 'a')[0], times(c, 'b')[0]].map((x) => (x as string[]).map((t) => t)).sort((x, y) => (x[0] as string).localeCompare(y[0] as string))
      expect(spans).toEqual([[at('2026-12-02', '09:00'), at('2026-12-02', '11:00')], [at('2026-12-02', '11:00'), at('2026-12-02', '13:00')]])
    }
    expectAllValid(s, r, TUE, 'reorganize')
  })

  it('Reorganize retains an existing block unchanged when nothing needs to move (Least changes)', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('a', 120, [wed('09:00', '13:00')]), wedTask('b', 60, [wed('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))],
    })
    const r = gen(s, TUE, REORG)
    const least = r.candidates.find((c) => c.strategy === 'least-changes')
    expect(least).toBeDefined()
    expect(alloc(least as GeneratedCandidate, 'a')).toMatchObject({ retainedBlockIds: ['blk'], newBlocks: [] })
    expect(alloc(least as GeneratedCandidate, 'b').status).toBe('complete')
    expectAllValid(s, r, TUE, 'reorganize')
  })

  it('keeps the existing schedule and reports the limitation when no reorganization can preserve it', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('a', 120, [wed('09:00', '11:00')]), wedTask('b', 120, [wed('09:00', '11:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))],
    })
    const r = gen(s, TUE, REORG)
    expect(r.kind).toBe('no-valid-reorganization')
    expect(r.baselineRetained).toBe(true)
    expect(r.candidates).toEqual([])
    expect(r.analysis.status).toBe('infeasible-proven')
  })

  it('never reduces a task’s allocation in any partial reorganization candidate', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('a', 120, [wed('09:00', '13:00')]), wedTask('b', 180, [wed('09:00', '13:00')]), wedTask('c', 60, [wed('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '11:00'), at('2026-12-02', '13:00'))],
    })
    const r = gen(s, TUE, REORG)
    expectAllValid(s, r, TUE, 'reorganize')
    for (const c of r.candidates) expect(alloc(c, 'a').retainedBlockIds.length > 0 || minutes(c, 'a') >= 120).toBe(true)
  })

  it('subtracts past and ongoing blocks, which stay untouched and are not double counted', () => {
    const now = clock('2026-12-02', '10:00')
    const s = withItems(baseSnapshot(), {
      tasks: [wedTask('t', 240, [wed('09:00', '17:00')], { allowSplit: true })],
      blocks: [makeBlock('past', 't', at('2026-12-01', '09:00'), at('2026-12-01', '10:00')), makeBlock('ongoing', 't', at('2026-12-02', '09:30'), at('2026-12-02', '10:30'))],
    })
    const r = gen(s, now, REORG)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of complete(r)) {
      expect(minutes(c, 't')).toBe(120)
      expect(alloc(c, 't').newBlocks.every((b) => Date.parse(b.start) >= Date.parse(at('2026-12-02', '10:30')))).toBe(true)
    }
    expectAllValid(s, r, now, 'reorganize')
  })

  it('does not move completed tasks or their blocks', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [makeTask('done', { completedAt: at('2026-12-01', '10:00'), preferredWindows: [wed('09:00', '13:00')], deadline: at('2026-12-02', '23:00') }), wedTask('open', 120, [wed('09:00', '13:00')])],
      blocks: [makeBlock('d', 'done', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))],
    })
    const r = gen(s, TUE, REORG)
    expect(r.candidates.every((c) => c.allocations.every((a) => a.taskId !== 'done'))).toBe(true)
    for (const c of r.candidates) expect(times(c, 'open')[0]?.[0]).toBe(at('2026-12-02', '11:00'))
  })
})

describe('AT-35 existing non-splittable tasks with several manual blocks', () => {
  const s = () =>
    withItems(baseSnapshot(), {
      tasks: [wedTask('t', 120, [wed('09:00', '12:00')]), wedTask('c', 60, [wed('09:00', '12:00')])],
      blocks: [makeBlock('x', 't', at('2026-12-02', '09:00'), at('2026-12-02', '10:00')), makeBlock('y', 't', at('2026-12-02', '11:00'), at('2026-12-02', '12:00'))],
    })

  it('either keeps the legacy blocks exactly as they are or replaces them with one valid session, never several new ones', () => {
    const snapshot = s()
    const r = gen(snapshot, TUE, REORG)
    expect(complete(r).length).toBeGreaterThan(0)
    for (const c of r.candidates) {
      const a = alloc(c, 't')
      const keptAll = a.retainedBlockIds.length === 2 && a.newBlocks.length === 0
      const replacedByOne = a.retainedBlockIds.length === 0 && a.newBlocks.length === 1 && minutes(c, 't') === 120
      expect(keptAll || replacedByOne, `${c.strategy}: ${JSON.stringify(a)}`).toBe(true)
    }
    expectAllValid(snapshot, r, TUE, 'reorganize')
  })

  it('offers the unchanged retention (Least changes) as well as a single-session replacement', () => {
    const r = gen(s(), TUE, REORG)
    expect(r.candidates.some((c) => alloc(c, 't').retainedBlockIds.length === 2)).toBe(true)
    expect(r.candidates.some((c) => alloc(c, 't').newBlocks.length === 1)).toBe(true)
  })

  it('retains a legacy block that overlaps a fixed event, flags it, and does not reuse its time', () => {
    const snapshot = withItems(baseSnapshot(), {
      tasks: [wedTask('u', 120, [wed('09:00', '12:00')]), wedTask('v', 60, [wed('09:00', '12:00')])],
      blocks: [makeBlock('bad', 'u', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))],
      events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:30') })],
    })
    const r = gen(snapshot, TUE, REORG)
    expect(r.pinned).toEqual([{ taskId: 'u', blockId: 'bad', reason: 'invalid-position' }])
    for (const c of r.candidates) {
      expect(alloc(c, 'u')).toMatchObject({ pinnedBlockIds: ['bad'], legacyConflict: true, unscheduledMinutes: 0 })
      expect(times(c, 'v')[0]?.[0]).toBe(at('2026-12-02', '11:00'))
    }
    expect(r.candidates.length).toBeGreaterThan(0)
    expectAllValid(snapshot, r, TUE, 'reorganize')
  })
})

describe('SPEC §4.2 hidden calendars, recurrence, horizon and expired tasks', () => {
  it('avoids every occurrence of a recurring event in a hidden calendar', () => {
    const base = withItems(baseSnapshot(), {
      tasks: [wedTask('t', 120, [wed('09:00', '13:00')], { deadline: at('2026-12-09', '23:00') })],
      events: [makeEvent('rec', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '11:00'), recurrence: { frequency: 'weekly', interval: 1, weekdays: [3] } })],
    })
    const s = { ...base, preferences: { ...base.preferences, visibleCalendarIds: [] } }
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    // The 10-11 occurrence repeats every Wednesday, so only 11:00-13:00 on a Wednesday can host the task.
    for (const c of complete(r)) expect([at('2026-12-02', '11:00'), at('2026-12-09', '11:00')]).toContain((times(c, 't')[0] as string[])[0])
    expect(complete(r).some((c) => times(c, 't')[0]?.[0] === at('2026-12-02', '11:00'))).toBe(true)
    expectAllValid(s, r)
  })

  it('plans inside the horizon for a task whose deadline lies beyond it, and reports that', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('far', { durationMinutes: 120, deadline: at('2027-12-31', '10:00') })] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    expect(r.horizon).toEqual({ end: Date.parse(at('2027-06-01', '00:00')), capped: true })
    expect(r.beyondHorizonTaskIds).toEqual(['far'])
    for (const c of r.candidates) for (const b of alloc(c, 'far').newBlocks) expect(Date.parse(b.end)).toBeLessThanOrEqual(r.horizon.end)
  })

  it('uses the last day inside the horizon and never the day after it', () => {
    const lastDay: TimeWindow = { daysOfWeek: ALL_DAYS, startTime: '09:00', endTime: '10:00', startDate: '2027-05-31' }
    const s = withItems(baseSnapshot(), { tasks: [makeTask('edge', { durationMinutes: 60, deadline: at('2027-06-01', '00:00'), preferredWindows: [lastDay] }), makeTask('after', { durationMinutes: 60, deadline: at('2027-06-03', '10:00'), preferredWindows: [{ ...lastDay, startDate: '2027-06-01' }] })] })
    const r = gen(s)
    expect(complete(r).length).toBe(0)
    expect(times(r.candidates[0] as GeneratedCandidate, 'edge')).toEqual([[at('2027-05-31', '09:00'), at('2027-05-31', '10:00')]])
    expect(alloc(r.candidates[0] as GeneratedCandidate, 'after').status).toBe('none')
    expect(r.analysis.diagnostics.find((d) => d.code === 'beyond-horizon')?.taskIds).toEqual(['after'])
    expect(r.claims.infeasibleProven).toBe(false)
  })

  it('does not present a schedule of the eligible tasks as covering everything outstanding', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('late', { deadline: at('2026-12-01', '08:00') }), wedTask('ok', 60, [wed('09:00', '12:00')])] })
    const r = gen(s)
    expect(complete(r).length).toBeGreaterThan(0)
    expect(r.outstandingNotCovered).toEqual([{ taskId: 'late', reason: 'deadline-passed' }])
    for (const c of r.candidates) expect(c.coversAllOutstanding).toBe(false)
    const clean = gen(withItems(baseSnapshot(), { tasks: [wedTask('ok', 60, [wed('09:00', '12:00')])] }))
    expect(clean.outstandingNotCovered).toEqual([])
    for (const c of clean.candidates) expect(c.coversAllOutstanding).toBe(true)
  })
})

describe('AT-38 search budgets, determinism and trivial workloads', () => {
  const crowded = () => withItems(baseSnapshot(), { tasks: Array.from({ length: 12 }, (_, i) => wedTask(`t${String(i).padStart(2, '0')}`, 60, [wed('09:00', '17:00')])) })

  it('reports per-run budget exhaustion accurately and still returns only valid candidates', () => {
    const s = crowded()
    const r = gen(s, TUE, KEEP, { limits: { nodesPerRun: 5 } })
    expect(r.search.limitReached).toBe(true)
    for (const run of r.search.runs) expect(run.nodes).toBeLessThanOrEqual(5)
    expect(r.search.runs.some((run) => run.limitReached)).toBe(true)
    expect(r.search.exhaustedWithinBounds).toBe(false)
    expectAllValid(s, r)
  })

  it('enforces the global budget across runs', () => {
    const r = gen(crowded(), TUE, KEEP, { limits: { nodesGlobal: 40 } })
    expect(r.search.nodes).toBeLessThanOrEqual(40)
    expect(r.search.globalLimitReached).toBe(true)
  })

  it('never treats a failed search as proof: claims come only from the analysis', () => {
    const r = gen(crowded(), TUE, KEEP, { limits: { nodesPerRun: 3 } })
    expect(r.claims.feasibleFound).toBe(false)
    expect(r.claims.infeasibleProven).toBe(r.analysis.status === 'infeasible-proven')
  })

  it('stays within the default limits on a larger workload', () => {
    const r = gen(crowded())
    expect(r.search.nodes).toBeLessThanOrEqual(30_000)
    for (const run of r.search.runs) expect(run.nodes).toBeLessThanOrEqual(3000)
    expect(r.search.runs.length).toBeLessThanOrEqual(10)
  })

  it('is deterministic, independent of storage order, and does not touch the snapshot', () => {
    const s = crowded()
    const before = JSON.stringify(s)
    const reversed = { ...s, flexibleTasks: [...s.flexibleTasks].reverse() }
    const first = JSON.stringify(gen(s))
    expect(JSON.stringify(gen(s))).toBe(first)
    expect(JSON.stringify(gen(reversed))).toBe(first)
    expect(JSON.stringify(s)).toBe(before)
  })

  it('has nothing to schedule for an empty workload or when everything is already allocated (Keep)', () => {
    expect(gen(baseSnapshot()).kind).toBe('nothing-to-schedule')
    const full = withItems(baseSnapshot(), { tasks: [wedTask('t', 60, [wed('09:00', '12:00')])], blocks: [makeBlock('b', 't', at('2026-12-02', '09:00'), at('2026-12-02', '10:00'))] })
    const r = gen(full)
    expect(r.kind).toBe('nothing-to-schedule')
    expect(r.candidates).toEqual([])
  })

  it('does not claim feasible-found: candidates are not validated yet', () => {
    const r = gen(withItems(baseSnapshot(), { tasks: [wedTask('t', 60, [wed('09:00', '12:00')])] }))
    expect(r.claims.feasibleFound).toBe(false)
    for (const c of r.candidates) expect(c.validated).toBe(false)
  })

  it('returns distinct candidates and counts duplicates it dropped, without padding to a target count', () => {
    const r = gen(withItems(baseSnapshot(), { tasks: [wedTask('t', 60, [wed('09:00', '09:30'), wed('09:00', '10:00')])] }))
    expect(new Set(r.candidates.map((c) => c.signature)).size).toBe(r.candidates.length)
    expect(r.search.duplicatesDropped).toBeGreaterThanOrEqual(0)
  })
})
