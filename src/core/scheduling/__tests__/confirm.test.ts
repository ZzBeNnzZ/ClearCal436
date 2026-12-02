import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { must } from '../../../test/must'
import type { AppSnapshot, FixedEvent } from '../../model/types'
import { taskProgress } from '../../schedule/taskStatus'
import { instantFromLocal } from '../../time/dates'
import { confirmPlan, rescheduleBlock } from '../confirm'
import { suggestPlans, type SuggestedPlan } from '../suggest'

const ZONE = 'America/Chicago'
const iso = (date: string, time: string) => instantFromLocal(date, time, ZONE)
const NOW = iso('2026-11-30', '06:00')
const STUDY = 'demo-task-study'
const ctx = { now: NOW, newIds: ['n1', 'n2', 'n3'], allowRelaxed: false }

function firstPlan(s: AppSnapshot, opts = {}): SuggestedPlan {
  const result = suggestPlans(s, STUDY, new Date(NOW), opts)
  if (result.kind !== 'plans') throw new Error(result.kind)
  return must(result.plans[0])
}
function applied(s: AppSnapshot, command: ReturnType<typeof confirmPlan>): AppSnapshot {
  const result = command(s)
  if (!result.ok) throw new Error(result.error.map((i) => i.message).join('; '))
  return result.value
}
function advising(s: AppSnapshot): AppSnapshot {
  const event: FixedEvent = {
    id: 'advising', type: 'fixed', calendarId: 'demo-cal-meetings', categoryId: 'cat-meetings', title: 'Advising', priority: 'unlisted',
    tags: [], createdAt: NOW, updatedAt: NOW, busy: true,
    span: { allDay: false, start: iso('2026-11-30', '12:00'), end: iso('2026-11-30', '13:00'), timeZone: ZONE },
  }
  return { ...s, fixedEvents: [...s.fixedEvents, event] }
}

describe('AT-14 confirm', () => {
  it('adds every block of the chosen plan at once', () => {
    const s = buildDemoSnapshot()
    const next = applied(s, confirmPlan(firstPlan(s), ctx))
    expect(next.taskBlocks).toEqual([{ id: 'n1', taskId: STUDY, start: iso('2026-11-30', '11:00'), end: iso('2026-11-30', '14:00') }])
    expect(taskProgress(next, STUDY).scheduledMinutes).toBe(180)
  })

  it('adds blocks only once when the same plan is confirmed twice', () => {
    const s = buildDemoSnapshot()
    const plan = firstPlan(s)
    const next = applied(s, confirmPlan(plan, ctx))
    expect(confirmPlan(plan, { ...ctx, newIds: ['x1'] })(next)).toMatchObject({ ok: false, error: [{ path: 'already-scheduled' }] })
  })

  it('rejects a stale plan that now overlaps a new commitment, naming it', () => {
    const s = buildDemoSnapshot()
    const plan = firstPlan(s)
    const changed = advising(s)
    const result = confirmPlan(plan, ctx)(changed)
    expect(result).toMatchObject({ ok: false, error: [{ path: 'conflict' }] })
    expect(!result.ok && result.error[0]?.message).toBe('This time now overlaps Advising (12:00 – 1:00 PM). Choose another time.')
  })

  it('needs explicit permission for a plan outside the usual hours', () => {
    const s = buildDemoSnapshot()
    s.flexibleTasks = s.flexibleTasks.map((t) => (t.id === STUDY ? { ...t, preferredWindows: [{ daysOfWeek: [1], startTime: '08:00', endTime: '11:00' }] } : t))
    const plan = firstPlan(s, { relax: 'whole-day' })
    expect(plan.relaxed).toBe(true)
    expect(confirmPlan(plan, ctx)(s)).toMatchObject({ ok: false, error: [{ path: 'outside-windows' }] })
    expect(confirmPlan(plan, { ...ctx, allowRelaxed: true })(s).ok).toBe(true)
  })

  it('rejects plans in the past, after the deadline, or for a missing or completed task', () => {
    const s = buildDemoSnapshot()
    const plan = firstPlan(s)
    expect(confirmPlan(plan, { ...ctx, now: iso('2026-11-30', '11:05') })(s)).toMatchObject({ ok: false, error: [{ path: 'in-past' }] })
    const late = { ...plan, blocks: [{ start: iso('2026-12-04', '09:00'), end: iso('2026-12-04', '10:15') }] }
    expect(confirmPlan(late, ctx)(s)).toMatchObject({ ok: false, error: [{ path: 'past-deadline' }] })
    expect(confirmPlan({ ...plan, taskId: 'gone' }, ctx)(s)).toMatchObject({ ok: false, error: [{ path: 'task-missing' }] })
    const done = { ...s, flexibleTasks: s.flexibleTasks.map((t) => (t.id === STUDY ? { ...t, completedAt: NOW } : t)) }
    expect(confirmPlan(plan, ctx)(done)).toMatchObject({ ok: false, error: [{ path: 'task-completed' }] })
  })

  it('moves a block to a new plan atomically, keeping the total minutes', () => {
    const s = buildDemoSnapshot()
    s.taskBlocks.push({ id: 'b1', taskId: STUDY, start: iso('2026-11-30', '11:00'), end: iso('2026-11-30', '14:00') })
    const conflicted = advising(s)
    const result = suggestPlans(conflicted, STUDY, new Date(NOW), { durationMinutes: 180, excludeBlockId: 'b1' })
    if (result.kind !== 'plans') throw new Error(result.kind)
    const next = applied(conflicted, rescheduleBlock('b1', must(result.plans[0]), ctx))
    expect(next.taskBlocks).toEqual([{ id: 'n1', taskId: STUDY, start: iso('2026-11-30', '13:00'), end: iso('2026-11-30', '16:00') }])
    expect(taskProgress(next, STUDY).scheduledMinutes).toBe(180)
    expect(rescheduleBlock('missing', must(result.plans[0]), ctx)(conflicted)).toMatchObject({ ok: false, error: [{ path: 'block-missing' }] })
  })
})
