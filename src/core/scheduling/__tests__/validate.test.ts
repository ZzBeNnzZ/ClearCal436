import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import type { AppSnapshot, TimeWindow } from '../../model/types'
import { generateCandidatesFor } from '../generate'
import type { GeneratedCandidate, ScheduleRequest, TaskAllocation, ViolationCode } from '../types'
import { validateCandidate } from '../validate'

const TUE = clock('2026-12-01', '09:00')
const KEEP: ScheduleRequest = { mode: 'keep' }
const REORG: ScheduleRequest = { mode: 'reorganize' }
const wed = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const task = (id: string, minutes: number, windows: TimeWindow[], over = {}) => makeTask(id, { durationMinutes: minutes, deadline: at('2026-12-02', '23:00'), preferredWindows: windows, ...over })

function firstComplete(s: AppSnapshot, request: ScheduleRequest = KEEP, now = TUE): GeneratedCandidate {
  const r = generateCandidatesFor(s, now, request)
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  const c = r.value.candidates.find((x) => x.complete) ?? r.value.candidates[0]
  if (!c) throw new Error('no candidate')
  return c
}
/** A copy of the candidate with one allocation changed. */
function tweak(c: GeneratedCandidate, taskId: string, change: (a: TaskAllocation) => Partial<TaskAllocation>): GeneratedCandidate {
  return { ...c, allocations: c.allocations.map((a) => (a.taskId === taskId ? { ...a, ...change(a) } : a)) }
}
const codes = (s: AppSnapshot, c: GeneratedCandidate, request: ScheduleRequest = KEEP, now = TUE): ViolationCode[] => validateCandidate(s, now, request, c).violations.map((v) => v.code)
const shift = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString()

describe('FR-011 independent validator accepts what the generator proposes', () => {
  it('accepts every candidate of several scenarios, in Keep and Reorganize', () => {
    const scenarios: [AppSnapshot, ScheduleRequest][] = [
      [withItems(baseSnapshot(), { tasks: [task('a', 120, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')], { allowSplit: true })], events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:30') })] }), KEEP],
      [withItems(baseSnapshot(), { tasks: [task('a', 120, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')])], blocks: [makeBlock('blk', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))] }), REORG],
      [withItems(baseSnapshot(), { tasks: [task('a', 240, [wed('09:00', '13:00')]), task('b', 240, [wed('09:00', '13:00')])] }), KEEP],
      [withItems(baseSnapshot(), { tasks: [task('odd', 100, [wed('08:00', '20:00')], { allowSplit: true, minSessionMinutes: 45, maxSessionMinutes: 50 })] }), KEEP],
    ]
    for (const [s, request] of scenarios) {
      const r = generateCandidatesFor(s, TUE, request)
      if (!r.ok) throw new Error('context')
      expect(r.value.candidates.length).toBeGreaterThan(0)
      for (const c of r.value.candidates) expect(validateCandidate(s, TUE, request, c), `${c.strategy}/${c.ordering}`).toEqual({ valid: true, violations: [] })
    }
  })

  it('does not change the candidate or the snapshot', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')])] })
    const c = firstComplete(s)
    const before = JSON.stringify([s, c])
    validateCandidate(s, TUE, KEEP, c)
    expect(JSON.stringify([s, c])).toBe(before)
  })
})

describe('SPEC §4.2 hard constraints are enforced on new blocks', () => {
  const s = withItems(baseSnapshot(), {
    tasks: [task('a', 60, [wed('09:00', '13:00')], { earliestStart: at('2026-12-02', '09:30') }), task('b', 60, [wed('09:00', '13:00')])],
    events: [makeEvent('e', { start: at('2026-12-02', '12:00'), end: at('2026-12-02', '12:30') })],
  })
  const good = firstComplete(s)
  const put = (taskId: string, start: string, end: string) => tweak(good, taskId, () => ({ newBlocks: [{ start, end }] }))
  const t = (time: string) => at('2026-12-02', time)

  it('the baseline is valid', () => {
    expect(codes(s, good)).toEqual([])
  })
  it('rejects a start off the 15-minute grid', () => {
    expect(codes(s, put('b', shift(t('10:00'), 7), shift(t('11:00'), 7)))).toContain('off-grid')
  })
  it('rejects empty, reversed and fractional-minute blocks', () => {
    expect(codes(s, put('b', t('10:00'), t('10:00')))).toContain('bad-duration')
    expect(codes(s, put('b', t('11:00'), t('10:00')))).toContain('bad-duration')
    expect(codes(s, put('b', t('10:00'), new Date(Date.parse(t('11:00')) + 30_000).toISOString()))).toContain('bad-duration')
  })
  it('rejects a block that starts before now', () => {
    expect(codes(s, put('b', t('08:00'), t('09:00')), KEEP, clock('2026-12-02', '08:30'))).toContain('in-past')
    expect(codes(s, put('b', t('09:00'), t('10:00')), KEEP, clock('2026-12-02', '09:10'))).toContain('in-past')
  })
  it('rejects a block before the earliest start', () => {
    expect(codes(s, put('a', t('09:00'), t('10:00')))).toContain('before-earliest')
  })
  it('rejects a block ending after the deadline', () => {
    const late = withItems(baseSnapshot(), { tasks: [task('x', 60, [{ daysOfWeek: [3], startTime: '09:00', endTime: '23:00' }], { deadline: at('2026-12-02', '11:00') })] })
    expect(codes(late, tweak(firstComplete(late), 'x', () => ({ newBlocks: [{ start: t('10:30'), end: t('11:30') }] })))).toContain('after-deadline')
  })
  it('rejects a block beyond the 182 day horizon', () => {
    const far = withItems(baseSnapshot(), { tasks: [makeTask('f', { durationMinutes: 60, deadline: at('2028-01-01', '10:00'), preferredWindows: [{ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '10:00' }] })] })
    expect(codes(far, tweak(firstComplete(far), 'f', () => ({ newBlocks: [{ start: at('2027-12-01', '09:00'), end: at('2027-12-01', '10:00') }] })))).toContain('beyond-horizon')
  })
  it('rejects a block outside the permitted windows', () => {
    expect(codes(s, put('b', t('13:00'), t('14:00')))).toContain('outside-window')
    expect(codes(s, put('b', t('12:30'), t('13:30')))).toContain('outside-window')
  })
  it('rejects overlap with fixed events, including partial overlap', () => {
    expect(codes(s, put('b', t('11:30'), t('12:30')))).toContain('overlaps-busy')
    expect(codes(s, put('b', t('12:15'), t('12:45')))).toContain('overlaps-busy')
  })
  it('allows back-to-back placement against busy time', () => {
    expect(codes(s, put('b', t('11:00'), t('12:00')))).toEqual([])
  })
  it('rejects overlap with events of a hidden calendar', () => {
    const hidden = { ...s, preferences: { ...s.preferences, visibleCalendarIds: [] } }
    expect(codes(hidden, put('b', t('11:30'), t('12:30')))).toContain('overlaps-busy')
  })
  it('rejects overlap with every occurrence of a recurring event', () => {
    const rec = withItems(baseSnapshot(), {
      tasks: [task('t', 60, [wed('09:00', '13:00')], { deadline: at('2026-12-09', '23:00') })],
      events: [makeEvent('r', { start: at('2026-11-25', '10:00'), end: at('2026-11-25', '11:00'), recurrence: { frequency: 'weekly', interval: 1, weekdays: [3] } })],
    })
    expect(codes(rec, tweak(firstComplete(rec), 't', () => ({ newBlocks: [{ start: at('2026-12-09', '10:00'), end: at('2026-12-09', '11:00') }] })))).toContain('overlaps-busy')
  })
  it('rejects overlap with an existing block of any task in Keep mode', () => {
    const withBlock = withItems(s, { blocks: [makeBlock('x', 'a', at('2026-12-02', '10:00'), at('2026-12-02', '10:30'))] })
    const c = tweak(firstComplete(withBlock), 'b', () => ({ newBlocks: [{ start: t('10:15'), end: t('11:15') }] }))
    expect(codes(withBlock, c)).toContain('overlaps-busy')
  })
  it('rejects overlap between new blocks of different tasks', () => {
    const c = tweak(put('a', t('10:00'), t('11:00')), 'b', () => ({ newBlocks: [{ start: t('10:30'), end: t('11:30') }] }))
    expect(codes(s, c)).toContain('overlaps-new')
  })
  it('rejects touching sessions of one task', () => {
    const split = withItems(baseSnapshot(), { tasks: [task('x', 120, [wed('09:00', '13:00')], { allowSplit: true })] })
    const c = tweak(firstComplete(split), 'x', () => ({ newBlocks: [{ start: t('09:00'), end: t('10:00') }, { start: t('10:00'), end: t('11:00') }] }))
    expect(codes(split, c)).toContain('touching-sessions')
  })
})

describe('SPEC §4.2 session rules and totals', () => {
  const t = (time: string) => at('2026-12-02', time)
  it('rejects a second session for a task that cannot split', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('x', 120, [wed('09:00', '13:00')])] })
    const c = tweak(firstComplete(s), 'x', () => ({ newBlocks: [{ start: t('09:00'), end: t('10:00') }, { start: t('11:00'), end: t('12:00') }] }))
    expect(codes(s, c)).toContain('split-not-allowed')
  })
  it('rejects sessions above the maximum and below the minimum, but allows a need below the minimum as one session', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('x', 120, [wed('09:00', '13:00')], { allowSplit: true, minSessionMinutes: 45, maxSessionMinutes: 90 })] })
    const longOne = tweak(firstComplete(s), 'x', () => ({ newBlocks: [{ start: t('09:00'), end: t('11:00') }] }))
    expect(codes(s, longOne)).toContain('session-too-long')
    const shortOnes = tweak(firstComplete(s), 'x', () => ({ newBlocks: [{ start: t('09:00'), end: t('09:30') }, { start: t('10:00'), end: t('11:30') }] }))
    expect(codes(s, shortOnes)).toContain('session-too-short')
    const tiny = withItems(baseSnapshot(), { tasks: [task('y', 20, [wed('09:00', '13:00')], { allowSplit: true })] })
    expect(codes(tiny, firstComplete(tiny))).toEqual([])
  })
  it('rejects more or fewer minutes than the task needs, and a status or total that does not match', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('x', 60, [wed('09:00', '13:00')], { allowSplit: true })] })
    const c = firstComplete(s)
    expect(codes(s, tweak(c, 'x', () => ({ newBlocks: [{ start: t('09:00'), end: t('11:00') }] })))).toContain('over-allocated')
    expect(codes(s, tweak(c, 'x', () => ({ newBlocks: [{ start: t('09:00'), end: t('09:45') }] })))).toContain('claim-mismatch')
    expect(codes(s, tweak(c, 'x', () => ({ unscheduledMinutes: 30 })))).toContain('claim-mismatch')
    expect(codes(s, tweak(c, 'x', () => ({ placedMinutes: 45 })))).toContain('claim-mismatch')
    expect(codes(s, tweak(c, 'x', () => ({ status: 'partial' })))).toContain('claim-mismatch')
    expect(codes(s, tweak(c, 'x', () => ({ targetMinutes: 90 })))).toContain('claim-mismatch')
  })
  it('rejects a complete claim when an eligible task is missing, or unscheduled ids that do not match', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')])] })
    const c = firstComplete(s)
    expect(codes(s, { ...c, allocations: c.allocations.filter((a) => a.taskId === 'a') })).toContain('claim-mismatch')
    expect(codes(s, { ...c, complete: false })).toContain('claim-mismatch')
    expect(codes(s, { ...c, unscheduledTaskIds: ['a'] })).toContain('claim-mismatch')
  })
  it('rejects unknown, completed, expired and unselected tasks', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')]), task('done', 60, [wed('09:00', '13:00')], { completedAt: at('2026-12-01', '08:00') }), task('late', 60, [wed('09:00', '13:00')], { deadline: at('2026-12-01', '08:00') })] })
    const c = firstComplete(s)
    const extra = (taskId: string): GeneratedCandidate => ({ ...c, allocations: [...c.allocations, { ...(c.allocations[0] as TaskAllocation), taskId }] })
    expect(codes(s, extra('ghost'))).toContain('unknown-task')
    expect(codes(s, extra('done'))).toContain('ineligible-task')
    expect(codes(s, extra('late'))).toContain('ineligible-task')
    expect(codes(s, { ...c, allocations: [...c.allocations, c.allocations[0] as TaskAllocation] })).toContain('duplicate-allocation')
    const two = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')])] })
    expect(codes(two, firstComplete(two), { mode: 'keep', taskIds: ['a'] })).toContain('ineligible-task')
  })
  it('rejects a candidate built for the other mode, and retained ids in Keep mode', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')])], blocks: [makeBlock('b1', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '09:30'))] })
    const c = firstComplete(s)
    expect(codes(s, c, REORG)).toContain('mode-mismatch')
    expect(codes(s, tweak(c, 'a', () => ({ retainedBlockIds: ['b1'] })))).toContain('retention-not-allowed')
  })
  it('refuses to validate when busy time cannot be fully expanded', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')], { deadline: at('2026-12-04', '23:00') })], events: [makeEvent('r', { start: at('2026-12-02', '07:00'), end: at('2026-12-02', '08:00'), recurrence: { frequency: 'daily', interval: 1 } })] })
    const c = firstComplete(s)
    const report = validateCandidate(s, TUE, KEEP, c, { maxOccurrences: 1 })
    expect(report.valid).toBe(false)
    expect(report.violations.map((v) => v.code)).toContain('incomplete-busy-time')
  })
  it('does not accept a claim that all outstanding work is covered while an expired task is left out', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')]), task('late', 60, [wed('09:00', '13:00')], { deadline: at('2026-12-01', '08:00') })] })
    const c = firstComplete(s)
    expect(c.coversAllOutstanding).toBe(false)
    expect(codes(s, c)).toEqual([])
    expect(codes(s, { ...c, coversAllOutstanding: true })).toContain('claim-mismatch')
  })
})

describe('FR-013 Reorganize validation preserves previously allocated work', () => {
  const t = (time: string) => at('2026-12-02', time)
  const s = () =>
    withItems(baseSnapshot(), {
      tasks: [task('a', 120, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'a', t('09:00'), t('11:00'))],
    })

  it('accepts retaining the block and placing the other task beside it', () => {
    const snapshot = s()
    const r = generateCandidatesFor(snapshot, TUE, REORG)
    if (!r.ok) throw new Error('ctx')
    const keep = r.value.candidates.find((c) => c.allocations.find((a) => a.taskId === 'a')?.retainedBlockIds.length)
    expect(keep).toBeDefined()
    expect(codes(snapshot, keep as GeneratedCandidate, REORG)).toEqual([])
  })
  it('rejects dropping the existing block without replacing its minutes', () => {
    const snapshot = s()
    const c = firstComplete(snapshot, REORG)
    const dropped = tweak(c, 'a', () => ({ retainedBlockIds: [], newBlocks: [], placedMinutes: 0, unscheduledMinutes: 120, status: 'none' }))
    expect(codes(snapshot, dropped, REORG)).toContain('allocation-reduced')
  })
  it('rejects replacing the block with fewer minutes', () => {
    const snapshot = s()
    const c = firstComplete(snapshot, REORG)
    const less = tweak(c, 'a', () => ({ retainedBlockIds: [], newBlocks: [{ start: t('11:00'), end: t('12:00') }], placedMinutes: 60, unscheduledMinutes: 60, status: 'partial' }))
    expect(codes(snapshot, less, REORG)).toContain('allocation-reduced')
  })
  it('lets a replaced block free its own time, but not time held by anything else', () => {
    const snapshot = s()
    const c = firstComplete(snapshot, REORG)
    const inPlace = tweak(c, 'a', () => ({ retainedBlockIds: [], newBlocks: [{ start: t('09:00'), end: t('11:00') }] }))
    expect(codes(snapshot, tweak(inPlace, 'b', () => ({ newBlocks: [{ start: t('11:00'), end: t('12:00') }] })), REORG)).toEqual([])
    expect(codes(snapshot, tweak(inPlace, 'b', () => ({ newBlocks: [{ start: t('10:30'), end: t('11:30') }] })), REORG)).toContain('overlaps-new')
  })
  it('rejects retaining a past or ongoing block, another task’s block or an unknown block', () => {
    const now = clock('2026-12-02', '10:00')
    const snapshot = s()
    const c = firstComplete(snapshot, REORG, TUE)
    const ongoing = withItems(baseSnapshot(), { tasks: [task('a', 240, [wed('09:00', '17:00')], { allowSplit: true })], blocks: [makeBlock('blk', 'a', t('09:00'), t('11:00'))] })
    expect(codes(ongoing, tweak(firstComplete(ongoing, REORG, now), 'a', () => ({ retainedBlockIds: ['blk'] })), REORG, now)).toContain('invalid-reference')
    expect(codes(snapshot, tweak(c, 'b', () => ({ retainedBlockIds: ['blk'] })), REORG)).toContain('invalid-reference')
    expect(codes(snapshot, tweak(c, 'b', () => ({ retainedBlockIds: ['nope'] })), REORG)).toContain('invalid-reference')
    expect(codes(snapshot, tweak(c, 'a', () => ({ retainedBlockIds: ['blk'], pinnedBlockIds: ['blk'] })), REORG)).toContain('invalid-reference')
  })
  it('keeps past and ongoing blocks as busy, not as movable', () => {
    const now = clock('2026-12-02', '10:00')
    const snapshot = withItems(baseSnapshot(), { tasks: [task('t', 240, [wed('09:00', '17:00')], { allowSplit: true })], blocks: [makeBlock('on', 't', t('09:30'), t('10:30'))] })
    const c = firstComplete(snapshot, REORG, now)
    expect(codes(snapshot, c, REORG, now)).toEqual([])
    const overlapOngoing = tweak(c, 't', () => ({ newBlocks: [{ start: t('10:00'), end: t('13:00') }] }))
    expect(codes(snapshot, overlapOngoing, REORG, now)).toContain('overlaps-busy')
  })
  it('accepts a legacy conflicting block that is retained and flagged, and counts its minutes', () => {
    const snapshot = withItems(baseSnapshot(), {
      tasks: [task('u', 120, [wed('09:00', '12:00')]), task('v', 60, [wed('09:00', '12:00')])],
      blocks: [makeBlock('bad', 'u', t('09:00'), t('11:00'))],
      events: [makeEvent('e', { start: t('10:00'), end: t('10:30') })],
    })
    const c = firstComplete(snapshot, REORG)
    expect(c.allocations.find((a) => a.taskId === 'u')?.pinnedBlockIds).toEqual(['bad'])
    expect(codes(snapshot, c, REORG)).toEqual([])
  })
})
