import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import type { AppSnapshot } from '../../model/types'
import { deleteCalendar } from '../calendars'
import type { SnapshotCommand } from '../command'
import { allowTaskSplit, completeTask, createTask, deleteTask, emptyTaskDraft, reopenTask, taskDraftFrom, updateTask, validateTaskDraft } from '../tasks'

const demo = buildDemoSnapshot()
const ctx = { id: 'task-new', now: '2026-12-02T15:00:00.000Z', timeZone: 'America/Chicago' }
const now = new Date(ctx.now)
const makeDraft = () => ({ ...emptyTaskDraft('2026-12-02', demo), title: 'Read notes', durationHours: 3, deadlineDate: '2026-12-04', deadlineTime: '10:00' })
const blocks = [
  { id: 'first', taskId: ctx.id, start: '2026-12-03T16:00:00.000Z', end: '2026-12-03T17:00:00.000Z' },
  { id: 'second', taskId: ctx.id, start: '2026-12-04T15:00:00.000Z', end: '2026-12-04T16:00:00.000Z' },
]

function apply(command: SnapshotCommand, s: AppSnapshot) {
  const result = command(s)
  if (!result.ok) throw new Error(JSON.stringify(result.error))
  return result.value
}

describe('AT-08 flexible tasks', () => {
  it('defaults to one hour due tomorrow, stores Chicago deadlines in UTC and leaves a new task unscheduled', () => {
    expect(emptyTaskDraft('2026-12-02', demo)).toMatchObject({ durationHours: 1, durationMinutes: 0, deadlineDate: '2026-12-03', deadlineTime: '17:00' })
    const d = { ...makeDraft(), usePreferredWindows: true, preferredWindows: demo.preferences.schedulingWindows, earliestDate: '2026-12-02', earliestTime: '11:00' }
    const s = apply(createTask(d, ctx), demo)
    const task = s.flexibleTasks.find((t) => t.id === ctx.id)
    if (!task) throw new Error('Task missing')
    expect(task).toMatchObject({ durationMinutes: 180, deadline: '2026-12-04T16:00:00.000Z' })
    expect(s.taskBlocks).toEqual(demo.taskBlocks)
    expect(taskDraftFrom(task, ctx.timeZone)).toEqual(d)
  })

  it('rejects invalid durations, dates, earliest start and per-task windows', () => {
    const d = makeDraft()
    for (const [hours, minutes] of [[0, 0], [168, 1], [-1, 65], [1.5, 0]] as const) {
      expect(createTask({ ...d, durationHours: hours, durationMinutes: minutes }, ctx)(demo).ok).toBe(false)
    }
    expect(validateTaskDraft({ ...d, deadlineDate: '2026-02-31' }, demo, now, 'create')).toHaveProperty('deadlineDate')
    expect(validateTaskDraft({ ...d, earliestDate: d.deadlineDate, earliestTime: d.deadlineTime }, demo, now, 'create')).toMatchObject({ earliestTime: 'Earliest start must be before the deadline' })
    expect(createTask({ ...d, usePreferredWindows: true, preferredWindows: [] }, ctx)(demo).ok).toBe(false)
  })

  it('rejects a past deadline on create and permits it on edit', () => {
    const d = makeDraft()
    const past = { ...d, deadlineDate: '2026-11-30' }
    expect(validateTaskDraft(past, demo, now, 'create')).toMatchObject({ deadlineDate: 'Choose a deadline in the future' })
    expect(updateTask(ctx.id, past, ctx)(apply(createTask(d, ctx), demo)).ok).toBe(true)
  })

  it('reviews all blocks on any duration or deadline change and removes only deselected blocks atomically', () => {
    const d = makeDraft()
    const s = { ...apply(createTask(d, ctx), demo), taskBlocks: blocks }
    for (const edit of [{ durationHours: 1 }, { durationHours: 4 }, { deadlineTime: '09:00' }]) {
      expect(updateTask(ctx.id, { ...d, ...edit }, ctx)(s)).toMatchObject({ ok: false, error: [{ path: 'blocks', code: 'choose-blocks' }] })
    }
    const shorter = { ...d, durationHours: 1 }
    expect(updateTask(ctx.id, shorter, ctx, ['first', 'second'])(s).ok).toBe(false)
    expect(updateTask(ctx.id, shorter, ctx, ['missing'])(s).ok).toBe(false)
    expect(apply(updateTask(ctx.id, shorter, ctx, ['first']), s).taskBlocks).toEqual([blocks[0]])
    expect(apply(updateTask(ctx.id, { ...d, title: 'Exam notes' }, ctx), s).taskBlocks).toEqual(blocks)
    expect(s.taskBlocks).toHaveLength(2)
  })

  it('completes and reopens a task and deletes its linked blocks', () => {
    const s = { ...apply(createTask(makeDraft(), ctx), demo), taskBlocks: blocks }
    const done = apply(completeTask(ctx.id, ctx.now), s)
    expect(done.flexibleTasks.at(-1)?.completedAt).toBe(ctx.now)
    expect(apply(reopenTask(ctx.id), done).flexibleTasks.at(-1)?.completedAt).toBeUndefined()
    const removed = apply(deleteTask(ctx.id), done)
    expect(removed.flexibleTasks).toEqual(demo.flexibleTasks)
    expect(removed.taskBlocks).toEqual([])
  })

  it('keeps linked blocks when moving a calendar and removes them with its tasks on delete', () => {
    const d = makeDraft()
    const s = { ...apply(createTask(d, ctx), demo), taskBlocks: blocks }
    const moved = apply(deleteCalendar(d.calendarId, { kind: 'move', targetCalendarId: 'demo-cal-work' }), s)
    expect(moved.flexibleTasks.at(-1)?.calendarId).toBe('demo-cal-work')
    expect(moved.taskBlocks).toEqual(blocks)
    const removed = apply(deleteCalendar(d.calendarId, { kind: 'delete-items' }), s)
    expect(removed.taskBlocks).toEqual([])
    expect(removed.flexibleTasks.some((task) => task.id === ctx.id)).toBe(false)
  })
})

describe('AT-13 allow splitting from a no-plan explanation', () => {
  it('turns on splitting without touching other fields or blocks', () => {
    const s = buildDemoSnapshot()
    s.taskBlocks.push({ id: 'b1', taskId: 'demo-task-study', start: '2026-11-30T17:00:00.000Z', end: '2026-11-30T18:00:00.000Z' })
    const result = allowTaskSplit('demo-task-study', '2026-11-30T12:00:00.000Z')(s)
    if (!result.ok) throw new Error('expected ok')
    const task = result.value.flexibleTasks.find((t) => t.id === 'demo-task-study')
    expect(task).toMatchObject({ allowSplit: true, durationMinutes: 180, updatedAt: '2026-11-30T12:00:00.000Z' })
    expect(result.value.taskBlocks).toEqual(s.taskBlocks)
    expect(allowTaskSplit('missing', '2026-11-30T12:00:00.000Z')(s).ok).toBe(false)
  })
})
