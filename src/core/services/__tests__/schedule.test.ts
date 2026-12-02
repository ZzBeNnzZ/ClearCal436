import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import { parseSnapshot } from '../../model/schemas'
import type { AppSnapshot, TimeWindow } from '../../model/types'
import { schedulingFingerprint as schedulingFingerprintOf } from '../../scheduling/fingerprint'
import { proposeSchedulesFor } from '../../scheduling/propose'
import type { GeneratedCandidate, ScheduleRequest } from '../../scheduling/types'
import { setDensity } from '../preferences'
import { blockWarnings } from '../blocks'
import { confirmPlan, createPlan, type ConfirmablePlan } from '../schedule'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'

const TUE = clock('2026-12-01', '09:00')
const KEEP: ScheduleRequest = { mode: 'keep' }
const REORG: ScheduleRequest = { mode: 'reorganize' }
const wed = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const task = (id: string, minutes: number, windows: TimeWindow[], over = {}) => makeTask(id, { durationMinutes: minutes, deadline: at('2026-12-02', '23:00'), preferredWindows: windows, ...over })
let n = 0
const newId = () => `new-${String(++n)}`

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}
function best(s: AppSnapshot, request: ScheduleRequest = KEEP, now = TUE, pick: (c: GeneratedCandidate) => boolean = () => true): GeneratedCandidate {
  const r = proposeSchedulesFor(s, now, request)
  if (!r.ok) throw new Error('context')
  const found = r.value.candidates.find((c) => pick(c.candidate))
  if (!found) throw new Error('no candidate')
  return found.candidate
}
function plan(s: AppSnapshot, request: ScheduleRequest = KEEP, now = TUE, candidate: GeneratedCandidate = best(s, request, now)): ConfirmablePlan {
  const r = createPlan(s, now, request, candidate, { newId })
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.value
}
const apply = (p: ConfirmablePlan, s: AppSnapshot, now = TUE) => confirmPlan(p, { now })(s)
const mustApply = (p: ConfirmablePlan, s: AppSnapshot, now = TUE): AppSnapshot => {
  const r = apply(p, s, now)
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.value
}
const paths = (r: ReturnType<typeof apply>) => (r.ok ? [] : r.error.map((i) => i.path))

describe('FR-013 confirming a Keep plan', () => {
  const two = () => withItems(baseSnapshot(), { tasks: [task('a', 120, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')], { allowSplit: true })], events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:30') })] })

  it('adds exactly the proposed blocks, linked to their tasks, and changes nothing else', () => {
    const s = two()
    const c = best(s)
    const next = mustApply(plan(s, KEEP, TUE, c), s)
    const added = next.taskBlocks.filter((b) => !s.taskBlocks.some((x) => x.id === b.id))
    const proposed = c.allocations.flatMap((a) => a.newBlocks.map((b) => `${a.taskId}|${b.start}|${b.end}`)).sort()
    expect(added.map((b) => `${b.taskId}|${b.start}|${b.end}`).sort()).toEqual(proposed)
    expect(added.every((b) => b.id.startsWith('new-'))).toBe(true)
    expect({ ...next, taskBlocks: [] }).toEqual({ ...s, taskBlocks: [] })
    expect(next.taskBlocks.slice(0, s.taskBlocks.length)).toEqual(s.taskBlocks)
  })

  it('produces a valid snapshot in which the older single-block checks find no warnings', () => {
    const s = two()
    const next = mustApply(plan(s), s)
    expect(parseSnapshot(next).ok).toBe(true)
    for (const b of next.taskBlocks) expect(blockWarnings(next, b.taskId, b.start, b.end, TUE.toISOString(), b.id), b.id).toEqual([])
  })

  it('is one command: a failure applies nothing, and the input snapshot is never modified', () => {
    const s = deepFreeze(two())
    const p = plan(s)
    const changed = deepFreeze(withItems(s, { events: [makeEvent('late', { start: at('2026-12-02', '09:00'), end: at('2026-12-02', '13:00') })] }))
    const r = apply(p, changed)
    expect(r.ok).toBe(false)
    expect(changed.taskBlocks).toEqual([])
    expect(apply(p, s).ok).toBe(true)
  })

  it('the proposal, validation and plan creation never modify the snapshot (generation and preview are read-only)', () => {
    const s = deepFreeze(two())
    const before = JSON.stringify(s)
    const c = best(s)
    createPlan(s, TUE, KEEP, c, { newId })
    expect(JSON.stringify(s)).toBe(before)
  })

  it('does not mark any task completed', () => {
    const s = two()
    const next = mustApply(plan(s), s)
    expect(next.flexibleTasks).toEqual(s.flexibleTasks)
  })
})

describe('FR-013 confirming a Reorganize plan', () => {
  const crowded = () =>
    withItems(baseSnapshot(), {
      tasks: [task('a', 120, [wed('09:00', '13:00')]), task('b', 120, [wed('09:00', '13:00')]), task('done', 60, [wed('09:00', '13:00')], { completedAt: at('2026-12-01', '08:00') })],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '10:00'), at('2026-12-02', '12:00')), makeBlock('d', 'done', at('2026-12-02', '13:00'), at('2026-12-02', '14:00'))],
    })

  it('moves the existing block, adds the other task, and leaves completed tasks and everything else alone', () => {
    const s = crowded()
    const c = best(s, REORG)
    expect(c.complete).toBe(true)
    const next = mustApply(plan(s, REORG, TUE, c), s, TUE)
    expect(next.taskBlocks.some((b) => b.id === 'blk')).toBe(false)
    expect(next.taskBlocks.find((b) => b.id === 'd')).toEqual(s.taskBlocks.find((b) => b.id === 'd'))
    expect(next.taskBlocks.filter((b) => b.taskId === 'a').reduce((t, b) => t + (Date.parse(b.end) - Date.parse(b.start)) / 60_000, 0)).toBe(120)
    expect(next.taskBlocks.filter((b) => b.taskId === 'b').reduce((t, b) => t + (Date.parse(b.end) - Date.parse(b.start)) / 60_000, 0)).toBe(120)
    expect(next.fixedEvents).toEqual(s.fixedEvents)
    expect(parseSnapshot(next).ok).toBe(true)
  })

  it('keeps retained blocks exactly as they are, including their ids', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 120, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')])], blocks: [makeBlock('blk', 'a', at('2026-12-02', '09:00'), at('2026-12-02', '11:00'))] })
    const c = best(s, REORG, TUE, (x) => x.allocations.some((a) => a.retainedBlockIds.includes('blk')))
    const next = mustApply(plan(s, REORG, TUE, c), s)
    expect(next.taskBlocks.find((b) => b.id === 'blk')).toEqual(s.taskBlocks[0])
    expect(next.taskBlocks).toHaveLength(2)
  })

  it('never reduces a task’s total allocation and keeps past and ongoing blocks', () => {
    const now = clock('2026-12-02', '10:00')
    const s = withItems(baseSnapshot(), {
      tasks: [task('t', 240, [wed('09:00', '17:00')], { allowSplit: true })],
      blocks: [makeBlock('past', 't', at('2026-12-01', '09:00'), at('2026-12-01', '10:00')), makeBlock('on', 't', at('2026-12-02', '09:30'), at('2026-12-02', '10:30'))],
    })
    const next = mustApply(plan(s, REORG, now), s, now)
    expect(next.taskBlocks.filter((b) => ['past', 'on'].includes(b.id))).toEqual(s.taskBlocks)
    const total = (snap: AppSnapshot) => snap.taskBlocks.reduce((t, b) => t + (Date.parse(b.end) - Date.parse(b.start)) / 60_000, 0)
    expect(total(next)).toBeGreaterThanOrEqual(total(s))
    expect(total(next)).toBe(240)
  })
})

describe('FR-013 confirmation revalidates against the current state and clock', () => {
  const s = () => withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')])] })

  it('refuses a plan after any scheduling change, and accepts it after display-only changes', () => {
    const base = s()
    const p = plan(base)
    const stale: AppSnapshot[] = [
      withItems(base, { events: [makeEvent('x', { start: at('2026-12-02', '15:00'), end: at('2026-12-02', '16:00') })] }),
      { ...base, flexibleTasks: base.flexibleTasks.map((t) => ({ ...t, priority: 'high' as const })) },
      { ...base, flexibleTasks: base.flexibleTasks.map((t) => ({ ...t, deadline: at('2026-12-03', '23:00') })) },
      { ...base, flexibleTasks: base.flexibleTasks.map((t) => ({ ...t, completedAt: at('2026-12-01', '08:00') })) },
      withItems(base, { blocks: [makeBlock('manual', 'a', at('2026-12-02', '12:00'), at('2026-12-02', '12:30'))] }),
      { ...base, preferences: { ...base.preferences, timeZone: 'America/New_York' } },
    ]
    for (const changed of stale) expect(paths(apply(p, changed))).toEqual(['plan.stale'])
    const display = { ...base, flexibleTasks: base.flexibleTasks.map((t) => ({ ...t, title: 'Renamed' })), preferences: { ...base.preferences, density: 'minimal' as const, visibleCalendarIds: [] }, revision: 9 }
    expect(apply(p, display).ok).toBe(true)
  })

  it('refuses to apply the same plan twice', () => {
    const base = s()
    const p = plan(base)
    const once = mustApply(p, base)
    expect(paths(apply(p, once))).toEqual(['plan.duplicate'])
    expect(once.taskBlocks).toHaveLength(1)
  })

  it('refuses a plan whose first block has started, and applies it while it is still ahead', () => {
    const base = s()
    const p = plan(base)
    const start = Date.parse(p.candidate.allocations[0]?.newBlocks[0]?.start ?? '')
    expect(paths(apply(p, base, new Date(start + 60_000)))).toEqual(['plan.invalid'])
    expect(apply(p, base, new Date(start - 15 * 60_000)).ok).toBe(true)
  })

  it('validates independently of the fingerprint: a conflict is caught even if the fingerprint matched', () => {
    const base = s()
    const p = plan(base)
    const block = p.candidate.allocations[0]?.newBlocks[0]
    const conflicted = withItems(base, { events: [makeEvent('x', { start: block?.start ?? '', end: block?.end ?? '' })] })
    const forged = { ...p, fingerprint: schedulingFingerprintOf(conflicted) }
    const r = apply(forged, conflicted)
    expect(paths(r)).toEqual(['plan.invalid'])
    expect(r.ok ? [] : r.error.map((i) => i.message).join(' ')).toMatch(/overlap/i)
  })

  it('refuses a plan whose blocks were tampered with', () => {
    const base = s()
    const p = plan(base)
    const bad = { ...p, blockIds: ['x', 'y'] }
    expect(paths(apply(bad, base))).toEqual(['plan.invalid'])
  })

  it('does not create plans from invalid candidates or from candidates that change nothing', () => {
    const base = s()
    const c = best(base)
    const corrupt = { ...c, allocations: c.allocations.map((a) => ({ ...a, newBlocks: [{ start: at('2026-12-02', '07:00'), end: at('2026-12-02', '08:00') }] })) }
    const r = createPlan(base, TUE, KEEP, corrupt, { newId })
    expect(r.ok ? [] : r.error.map((i) => i.path)).toEqual(['plan.invalid'])
    const nothing = { ...c, allocations: c.allocations.map((a) => ({ ...a, newBlocks: [], placedMinutes: 0, unscheduledMinutes: 60, status: 'none' as const })), complete: false, unscheduledTaskIds: ['a'] }
    const e = createPlan(base, TUE, KEEP, nothing, { newId })
    expect(e.ok ? [] : e.error.map((i) => i.path)).toEqual(['plan.empty'])
  })
})

describe('ADR-071 the study fixture schedules end to end', () => {
  it('proposes, confirms and leaves a conflict-free calendar, whenever the prototype is opened', () => {
    for (const iso of ['2026-11-30T15:00:00.000Z', '2026-12-02T15:00:00.000Z', '2027-05-12T16:00:00.000Z']) {
      const now = new Date(iso)
      const today = iso.slice(0, 10)
      const anchor = new Date(Date.parse(`${today}T12:00:00Z`))
      anchor.setUTCDate(anchor.getUTCDate() + ((8 - anchor.getUTCDay()) % 7))
      const s = buildDemoSnapshot(anchor.toISOString().slice(0, 10))
      const r = proposeSchedulesFor(s, now, KEEP)
      if (!r.ok) throw new Error('context')
      expect(r.value.status, iso).toBe('feasible-found')
      const candidate = (r.value.candidates[0] as { candidate: GeneratedCandidate }).candidate
      const created = createPlan(s, now, KEEP, candidate, { newId })
      if (!created.ok) throw new Error(JSON.stringify(created.error))
      const next = mustApply(created.value, s, now)
      expect(next.taskBlocks.length).toBeGreaterThanOrEqual(4)
      for (const b of next.taskBlocks) expect(blockWarnings(next, b.taskId, b.start, b.end, now.toISOString(), b.id), `${iso} ${b.id}`).toEqual([])
    }
  })
})

describe('FR-022 display-only commands are unaffected', () => {
  it('a display change does not make a plan stale', () => {
    const base = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')])] })
    const p = plan(base)
    const changed = setDensity('minimal')(base)
    expect(changed.ok).toBe(true)
    if (changed.ok) expect(apply(p, changed.value).ok).toBe(true)
  })
})
