import { at, baseSnapshot, clock, makeBlock, makeTask, withItems } from '../../../test/builders'
import { proposeSchedulesFor } from '../../../core/scheduling/propose'
import type { ProposalResult, ScheduleRequest, SelectedCandidate } from '../../../core/scheduling/types'
import type { AppSnapshot, TimeWindow } from '../../../core/model/types'
import { buildPreview, describeCandidate, excludedNotes, outcomeNotice, schedulable } from '../model'
import { handleSchedulerRequest } from '../schedulerProtocol'

const NOW = clock('2026-12-02', '09:00')
const win = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const task = (id: string, minutes: number, windows: TimeWindow[], over = {}) => makeTask(id, { durationMinutes: minutes, deadline: at('2026-12-02', '23:00'), preferredWindows: windows, ...over })
function propose(s: AppSnapshot, request: ScheduleRequest = { mode: 'keep' }): ProposalResult {
  const r = proposeSchedulesFor(s, NOW, request)
  if (!r.ok) throw new Error('context')
  return r.value
}
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}

describe('FR-011 what can be scheduled', () => {
  it('counts outstanding tasks and remaining time from the existing task progress, ignoring completed and overdue ones', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [task('a', 120, []), task('b', 60, []), task('done', 60, [], { completedAt: at('2026-12-01', '08:00') }), task('late', 60, [], { deadline: at('2026-12-01', '08:00') })],
      blocks: [makeBlock('x', 'a', at('2026-12-02', '10:00'), at('2026-12-02', '11:00'))],
    })
    expect(schedulable(s, NOW)).toMatchObject({ tasks: 2, remainingMinutes: 60 + 60, overdue: 1, movableOnly: 0, canGenerate: true, reason: null })
  })

  it('is unavailable, with a reason, when there is nothing to schedule or reorganize', () => {
    expect(schedulable(baseSnapshot(), NOW)).toMatchObject({ canGenerate: false, reason: expect.stringMatching(/no flexible tasks/i) as string })
    const full = withItems(baseSnapshot(), { tasks: [task('a', 60, [])], blocks: [makeBlock('x', 'a', at('2026-12-01', '10:00'), at('2026-12-01', '11:00'))] })
    expect(schedulable(full, NOW)).toMatchObject({ canGenerate: false, reason: expect.stringMatching(/nothing to schedule/i) as string })
  })

  it('a fully scheduled task with future blocks can still be reorganized', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 60, [])], blocks: [makeBlock('x', 'a', at('2026-12-02', '10:00'), at('2026-12-02', '11:00'))] })
    expect(schedulable(s, NOW)).toMatchObject({ tasks: 0, movableOnly: 1, canGenerate: true })
  })
})

describe('FR-011 scheduler protocol (what the worker runs)', () => {
  const s = () => withItems(baseSnapshot(), { tasks: [task('a', 60, [win('09:00', '13:00')])] })

  it('returns a validated proposal without the raw candidate pool', () => {
    const out = handleSchedulerRequest({ snapshot: s(), now: NOW.getTime(), request: { mode: 'keep' } })
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.proposal).toMatchObject({ status: 'feasible-found', validated: true })
    expect(out.proposal.candidates.length).toBeGreaterThan(0)
    expect(out.proposal.generation.candidates).toEqual([])
    for (const c of out.proposal.candidates) expect(c.candidate.validated).toBe(true)
  })

  it('never modifies its input and survives structured cloning, as a worker message must', () => {
    const snapshot = deepFreeze(s())
    const out = handleSchedulerRequest({ snapshot, now: NOW.getTime(), request: { mode: 'keep' } })
    expect(structuredClone(out)).toEqual(out)
  })

  it('reports a clear message instead of throwing', () => {
    const many = withItems(baseSnapshot(), { tasks: Array.from({ length: 61 }, (_, i) => task(`t${String(i)}`, 30, [])) })
    const out = handleSchedulerRequest({ snapshot: many, now: NOW.getTime(), request: { mode: 'keep' } })
    expect(out).toMatchObject({ ok: false, message: expect.stringMatching(/up to 60 tasks/) as string })
    const broken = handleSchedulerRequest({ snapshot: null as unknown as AppSnapshot, now: NOW.getTime(), request: { mode: 'keep' } })
    expect(broken).toMatchObject({ ok: false, message: expect.stringMatching(/went wrong/) as string })
  })
})

describe('FR-011 describing candidates', () => {
  it('gives each option a label, a benefit, the requested facts and its unscheduled work', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 240, [win('09:00', '13:00')], { title: 'Alpha' }), task('b', 240, [win('09:00', '13:00')], { title: 'Beta' })] })
    const p = propose(s)
    expect(p.tier).toBe('partial')
    const view = describeCandidate(p.candidates[0] as SelectedCandidate, s)
    expect(view.partial).toBe(true)
    expect(view.label).toBe('Best overall')
    expect(view.facts[0]).toBe('1 of 2 tasks fully scheduled')
    expect(view.facts).toContain('Scheduled: 4 hours')
    expect(view.facts).toContain('Not scheduled: 4 hours')
    expect(view.unscheduled).toHaveLength(1)
    expect(view.benefit.length).toBeGreaterThan(10)
  })

  it('gives different labels and benefits to different strategies', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('long', { durationMinutes: 480, allowSplit: true, deadline: at('2026-12-05', '20:00'), preferredWindows: [{ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '08:00', endTime: '20:00' }] })] })
    const p = propose(s)
    const views = p.candidates.map((c) => describeCandidate(c, s))
    expect(new Set(views.map((v) => v.label)).size).toBeGreaterThan(1)
    expect(new Set(views.map((v) => v.benefit)).size).toBeGreaterThan(1)
    expect(views.every((v) => !v.partial)).toBe(true)
  })
})

describe('FR-011 AT-38 outcome messages keep proof and search exhaustion apart', () => {
  it('says proven only when the analysis proved it, and otherwise says nothing was proven', () => {
    const proven = propose(withItems(baseSnapshot(), { tasks: [task('big', 240, [win('09:00', '11:00')])] }))
    expect(proven.candidates).toEqual([])
    const n1 = outcomeNotice(proven, baseSnapshot())
    expect(n1?.text).toMatch(/proved this/)
    expect(n1?.reasons.length).toBeGreaterThan(0)

    const many = withItems(baseSnapshot(), { tasks: Array.from({ length: 6 }, (_, i) => task(`t${String(i)}`, 30, [win('09:00', '17:00')])) })
    const exhausted = proposeSchedulesFor(many, NOW, { mode: 'keep' }, { limits: { nodesPerRun: 2 } })
    if (!exhausted.ok) throw new Error('ctx')
    const n2 = outcomeNotice(exhausted.value, many)
    expect(n2?.text).toMatch(/does not prove that none exists/)
    expect(n2?.text).not.toMatch(/proved this/)
    expect(n2?.text).toMatch(/search also reached its limits/)
  })

  it('a partial result says whether the shortfall is proven', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('a', 240, [win('09:00', '13:00')]), task('b', 240, [win('09:00', '13:00')])] })
    expect(outcomeNotice(propose(s), s)?.text).toMatch(/Not everything can fit. ClearCal proved this/)
  })

  it('has no notice for a complete result, and a plain one for nothing to schedule', () => {
    const ok = withItems(baseSnapshot(), { tasks: [task('a', 60, [win('09:00', '13:00')])] })
    expect(outcomeNotice(propose(ok), ok)).toBeNull()
    expect(outcomeNotice(propose(baseSnapshot()), baseSnapshot())?.text).toMatch(/nothing to schedule/)
  })

  it('names overdue tasks and tasks planned only to the horizon', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [task('a', 60, [win('09:00', '13:00')]), task('late', 60, [], { title: 'Late one', deadline: at('2026-12-01', '08:00') }), makeTask('far', { title: 'Far one', durationMinutes: 60, deadline: at('2028-01-01', '10:00') })],
    })
    const notes = excludedNotes(propose(s), s)
    expect(notes.some((n) => /Overdue and not scheduled: Late one/.test(n))).toBe(true)
    expect(notes.some((n) => /Planned only up to .*Far one/.test(n))).toBe(true)
  })
})

describe('FR-013 preview data', () => {
  it('lays proposed blocks over existing commitments without touching the snapshot', () => {
    const s = deepFreeze(withItems(baseSnapshot(), { tasks: [task('a', 60, [win('09:00', '13:00')])] }))
    const c = (propose(s).candidates[0] as SelectedCandidate).candidate
    const preview = buildPreview(s, c, NOW)
    expect(preview.days).toHaveLength(1)
    expect(preview.days[0]?.rows.map((r) => r.kind)).toEqual(['proposed'])
    expect(preview.counts).toEqual({ added: 1, kept: 0, moved: 0, replaced: 0 })
  })

  it('in Reorganize, marks moved blocks, their old places and kept blocks', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [task('a', 120, [win('09:00', '13:00')]), task('b', 120, [win('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '10:00'), at('2026-12-02', '12:00'))],
    })
    const p = propose(s, { mode: 'reorganize' })
    const moved = p.candidates.find((c) => c.candidate.allocations.find((a) => a.taskId === 'a')?.retainedBlockIds.length === 0)
    expect(moved).toBeDefined()
    const preview = buildPreview(s, (moved as SelectedCandidate).candidate, NOW)
    const rows = preview.days.flatMap((d) => d.rows)
    expect(rows.filter((r) => r.kind === 'removed')).toHaveLength(1)
    expect(rows.find((r) => r.kind === 'removed')?.note).toMatch(/moves to its new time/i)
    expect(rows.some((r) => r.kind === 'proposed' && /^Moved from/.test(r.note ?? ''))).toBe(true)
    expect(preview.counts).toMatchObject({ moved: 1, replaced: 0 })
  })
})
