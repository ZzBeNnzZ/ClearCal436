import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems, ZONE } from '../../../test/builders'
import type { AppSnapshot, FixedEvent, Id } from '../../model/types'
import { instantFromLocal } from '../../time/dates'
import { buildContext } from '../context'
import type { ScheduleRequest, SchedulingContext } from '../types'

const KEEP: ScheduleRequest = { mode: 'keep' }
const REORG: ScheduleRequest = { mode: 'reorganize' }
const ms = (date: string, time: string) => Date.parse(instantFromLocal(date, time, ZONE))
const minutesOf = (list: { start: number; end: number }[]) => list.reduce((sum, i) => sum + (i.end - i.start) / 60_000, 0)

function build(s: AppSnapshot, now: Date, request: ScheduleRequest = KEEP, options?: { maxOccurrences?: number }): SchedulingContext {
  const result = buildContext(s, now, request, options)
  if (!result.ok) throw new Error(`context failed: ${JSON.stringify(result.error)}`)
  return result.value
}
const task = (c: SchedulingContext, id: Id) => {
  const found = c.tasks.find((t) => t.task.id === id)
  if (!found) throw new Error(`task ${id} not eligible`)
  return found
}
const NOW = clock('2026-12-02', '09:00')

describe('FR-011 eligibility and remaining need (Keep mode)', () => {
  it('schedules only the remaining need, counting every existing block as allocated', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [makeTask('t', { durationMinutes: 180 })],
      blocks: [makeBlock('b1', 't', at('2026-12-02', '12:00'), at('2026-12-02', '13:00')), makeBlock('b2', 't', at('2026-12-01', '12:00'), at('2026-12-01', '12:30'))],
    })
    const t = task(build(s, NOW), 't')
    expect(t.preservedMinutes).toBe(90)
    expect(t.movableBlocks).toEqual([])
    expect(t.needMinutes).toBe(90)
    expect(t.targetMinutes).toBe(90)
    expect(t.minutesBefore).toBe(90)
  })

  it('excludes completed tasks, passed deadlines, fully allocated tasks and tasks outside the request, with reasons', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [
        makeTask('done', { completedAt: at('2026-12-01', '10:00') }),
        makeTask('late', { deadline: at('2026-12-02', '08:00') }),
        makeTask('full', { durationMinutes: 60 }),
        makeTask('open'),
        makeTask('other'),
      ],
      blocks: [makeBlock('b', 'full', at('2026-12-03', '10:00'), at('2026-12-03', '11:00'))],
    })
    const c = build(s, NOW, { mode: 'keep', taskIds: ['open', 'late', 'done', 'full', 'ghost'] })
    expect(c.tasks.map((t) => t.task.id)).toEqual(['open'])
    expect(Object.fromEntries(c.excluded.map((e) => [e.taskId, e.reason]))).toEqual({ done: 'completed', late: 'deadline-passed', full: 'nothing-remaining', other: 'not-selected' })
    expect(c.unknownTaskIds).toEqual(['ghost'])
  })

  it('treats a task whose deadline equals now as passed, but one due before the next grid point as eligible with no usable time', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('eq', { deadline: at('2026-12-02', '09:07') }), makeTask('soon', { deadline: at('2026-12-02', '09:10') })] })
    const c = build(s, clock('2026-12-02', '09:07'))
    expect(c.excluded.map((e) => [e.taskId, e.reason])).toEqual([['eq', 'deadline-passed']])
    expect(task(c, 'soon').usable).toEqual([])
    expect(task(c, 'soon').window).toBeNull()
  })

  it('lists eligible tasks in a stable order (by id) and never mutates the snapshot', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('b'), makeTask('a'), makeTask('c')] })
    const before = JSON.stringify(s)
    const c = build(s, NOW)
    expect(c.tasks.map((t) => t.task.id)).toEqual(['a', 'b', 'c'])
    expect(JSON.stringify(s)).toBe(before)
    expect(JSON.stringify(build(s, NOW))).toBe(JSON.stringify(c))
  })

  it('refuses more than 60 eligible tasks explicitly, and accepts exactly 60', () => {
    const many = (n: number) => withItems(baseSnapshot(), { tasks: Array.from({ length: n }, (_, i) => makeTask(`t${String(i).padStart(2, '0')}`)) })
    const refused = buildContext(many(61), NOW, KEEP)
    expect(refused).toEqual({ ok: false, error: { code: 'too-many-tasks', count: 61, max: 60 } })
    expect(buildContext(many(60), NOW, KEEP).ok).toBe(true)
  })

  it('uses a task subset to stay under the cap', () => {
    const s = withItems(baseSnapshot(), { tasks: Array.from({ length: 70 }, (_, i) => makeTask(`t${String(i).padStart(2, '0')}`)) })
    const ok = buildContext(s, NOW, { mode: 'keep', taskIds: ['t01', 't02'] })
    expect(ok.ok && ok.value.tasks.length).toBe(2)
  })
})

describe('FR-012 session bounds in the context', () => {
  it('defaults the minimum to 30 minutes with no maximum, and honors task overrides', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('d'), makeTask('o', { minSessionMinutes: 45, maxSessionMinutes: 120, allowSplit: true })] })
    const c = build(s, NOW)
    expect(task(c, 'd').minSession).toBe(30)
    expect(task(c, 'd').maxSession).toBeUndefined()
    expect(task(c, 'o')).toMatchObject({ minSession: 45, maxSession: 120 })
  })

  it('flags impossible configurations without excluding the task', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [
        makeTask('minmax', { allowSplit: true, durationMinutes: 240, minSessionMinutes: 90, maxSessionMinutes: 60 }),
        makeTask('maxlow', { allowSplit: false, durationMinutes: 120, maxSessionMinutes: 60 }),
        makeTask('fine', { allowSplit: true, durationMinutes: 240, maxSessionMinutes: 120 }),
        makeTask('small', { allowSplit: true, durationMinutes: 20, minSessionMinutes: 90, maxSessionMinutes: 60 }),
      ],
    })
    const c = build(s, NOW)
    expect(task(c, 'minmax').configIssue).toBe('min-exceeds-max')
    expect(task(c, 'maxlow').configIssue).toBe('max-below-need')
    expect(task(c, 'fine').configIssue).toBeUndefined()
    // A need below the minimum is one session of exactly that length, so the bounds do not conflict.
    expect(task(c, 'small').configIssue).toBeUndefined()
  })
})

describe('FR-013 / AT-35 Reorganize mode: preserved versus movable blocks', () => {
  // 09:05 rounds up to 09:15, so a block starting 09:07 is "about to start" and stays put.
  const NOW = clock('2026-12-02', '09:05')
  const s = withItems(baseSnapshot(), {
    tasks: [makeTask('t', { durationMinutes: 300, allowSplit: true })],
    blocks: [
      makeBlock('past', 't', at('2026-12-01', '10:00'), at('2026-12-01', '11:00')),
      makeBlock('ongoing', 't', at('2026-12-02', '08:30'), at('2026-12-02', '09:30')),
      makeBlock('soon', 't', at('2026-12-02', '09:07'), at('2026-12-02', '09:37')),
      makeBlock('future1', 't', at('2026-12-02', '14:00'), at('2026-12-02', '15:30')),
      makeBlock('future2', 't', at('2026-12-03', '09:00'), at('2026-12-03', '10:00')),
    ],
  })

  it('preserves past, ongoing and about-to-start blocks and makes later blocks movable', () => {
    const t = task(build(s, NOW, REORG), 't')
    expect(t.preservedMinutes).toBe(60 + 60 + 30)
    expect(t.movableBlocks.map((b) => b.id).sort()).toEqual(['future1', 'future2'])
    expect(t.movableMinutes).toBe(150)
    expect(t.minutesBefore).toBe(300)
  })

  it('does not double count movable minutes: need is duration minus preserved only', () => {
    const t = task(build(s, NOW, REORG), 't')
    expect(t.needMinutes).toBe(300 - 150)
    expect(t.targetMinutes).toBe(150)
  })

  it('treats a block starting exactly at the rounded now as movable', () => {
    const edge = withItems(baseSnapshot(), { tasks: [makeTask('t')], blocks: [makeBlock('edge', 't', at('2026-12-02', '09:00'), at('2026-12-02', '10:00'))] })
    expect(task(build(edge, clock('2026-12-02', '09:00'), REORG), 't').movableBlocks.map((b) => b.id)).toEqual(['edge'])
    // One minute later the rounded now is 09:15, so the block has already started and is preserved.
    const later = build(edge, clock('2026-12-02', '09:01'), REORG)
    expect(later.tasks).toEqual([])
    expect(later.excluded).toEqual([{ taskId: 't', reason: 'nothing-remaining' }])
    expect(later.preservedBlocks.map((b) => b.id)).toEqual(['edge'])
  })

  it('keeps over-allocated time: the target is the larger of need and movable minutes', () => {
    const over = withItems(baseSnapshot(), {
      tasks: [makeTask('t', { durationMinutes: 60 })],
      blocks: [makeBlock('a', 't', at('2026-12-03', '09:00'), at('2026-12-03', '10:00')), makeBlock('b', 't', at('2026-12-03', '11:00'), at('2026-12-03', '12:00'))],
    })
    const t = task(build(over, NOW, REORG), 't')
    expect(t.needMinutes).toBe(60)
    expect(t.movableMinutes).toBe(120)
    expect(t.targetMinutes).toBe(120)
    expect(t.minutesBefore).toBe(120)
  })

  it('makes fully allocated tasks eligible so their blocks can move, unlike Keep mode', () => {
    const full = withItems(baseSnapshot(), { tasks: [makeTask('t', { durationMinutes: 60 })], blocks: [makeBlock('a', 't', at('2026-12-03', '09:00'), at('2026-12-03', '10:00'))] })
    expect(build(full, NOW, KEEP).tasks).toEqual([])
    expect(task(build(full, NOW, REORG), 't').needMinutes).toBe(60)
  })

  it('never moves blocks of completed tasks or of tasks outside the request, which stay busy', () => {
    const mixed = withItems(baseSnapshot(), {
      tasks: [makeTask('done', { completedAt: at('2026-12-01', '10:00') }), makeTask('active'), makeTask('skipped')],
      blocks: [
        makeBlock('d1', 'done', at('2026-12-03', '09:00'), at('2026-12-03', '10:00')),
        makeBlock('a1', 'active', at('2026-12-03', '11:00'), at('2026-12-03', '12:00')),
        makeBlock('s1', 'skipped', at('2026-12-03', '13:00'), at('2026-12-03', '14:00')),
      ],
    })
    const c = build(mixed, NOW, { mode: 'reorganize', taskIds: ['active', 'done'] })
    expect(c.movableBlocks.map((b) => b.id)).toEqual(['a1'])
    expect(c.preservedBlocks.map((b) => b.id).sort()).toEqual(['d1', 's1'])
    const busyMinutes = minutesOf(c.busy)
    expect(busyMinutes).toBe(120)
    expect(c.busy).toEqual([
      { start: ms('2026-12-03', '09:00'), end: ms('2026-12-03', '10:00') },
      { start: ms('2026-12-03', '13:00'), end: ms('2026-12-03', '14:00') },
    ])
  })

  it('removes movable blocks from the busy set in Reorganize but keeps them busy in Keep', () => {
    const pending = { ...s, flexibleTasks: [makeTask('t', { durationMinutes: 400, allowSplit: true })] }
    const keep = build(pending, NOW, KEEP)
    const reorg = build(pending, NOW, REORG)
    expect(keep.busy.some((i) => i.start === ms('2026-12-02', '14:00'))).toBe(true)
    expect(reorg.busy.some((i) => i.start === ms('2026-12-02', '14:00'))).toBe(false)
    expect(reorg.busy.some((i) => i.start === ms('2026-12-02', '08:30'))).toBe(true)
  })
})

describe('SPEC §4.2 busy time: hidden calendars, free events, all-day events, recurrence', () => {
  it('includes events of hidden calendars and ignores events marked free', () => {
    const s0 = withItems(baseSnapshot(), {
      tasks: [makeTask('t')],
      events: [makeEvent('busy', { start: at('2026-12-03', '10:00'), end: at('2026-12-03', '11:00') }), makeEvent('free', { start: at('2026-12-03', '12:00'), end: at('2026-12-03', '13:00'), busy: false })],
    })
    const s = { ...s0, preferences: { ...s0.preferences, visibleCalendarIds: [] } }
    expect(build(s, NOW).busy).toEqual([{ start: ms('2026-12-03', '10:00'), end: ms('2026-12-03', '11:00') }])
  })

  it('blocks the whole local day for an all-day busy event (existing semantics are preserved)', () => {
    const allDay: FixedEvent = { ...makeEvent('holiday'), span: { allDay: true, startDate: '2026-12-03', endDateExclusive: '2026-12-04', timeZone: ZONE } }
    const s = withItems(baseSnapshot(), { tasks: [makeTask('t')], events: [allDay, { ...allDay, id: 'marker', busy: false, span: { ...allDay.span, startDate: '2026-12-04', endDateExclusive: '2026-12-05' } as FixedEvent['span'] }] })
    expect(build(s, NOW).busy).toEqual([{ start: ms('2026-12-03', '00:00'), end: ms('2026-12-04', '00:00') }])
  })

  it('expands recurring events, honoring cancelled and moved occurrences', () => {
    const weekly = makeEvent('weekly', { start: at('2026-11-30', '10:00'), end: at('2026-11-30', '11:00'), recurrence: { frequency: 'weekly', interval: 1, weekdays: [1, 3, 5] } })
    const s = withItems(baseSnapshot(), {
      tasks: [makeTask('t', { deadline: at('2026-12-05', '23:59') })],
      events: [weekly],
      exceptions: [
        { eventId: 'weekly', originalOccurrenceKey: at('2026-12-02', '10:00'), cancelled: true },
        { eventId: 'weekly', originalOccurrenceKey: at('2026-12-04', '10:00'), cancelled: false, override: { span: { allDay: false, start: at('2026-12-04', '15:00'), end: at('2026-12-04', '16:00'), timeZone: ZONE } } },
      ],
    })
    expect(build(s, NOW).busy).toEqual([{ start: ms('2026-12-04', '15:00'), end: ms('2026-12-04', '16:00') }])
  })

  it('includes blocks of tasks that are not part of the request as busy time', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('mine'), makeTask('theirs')], blocks: [makeBlock('x', 'theirs', at('2026-12-03', '10:00'), at('2026-12-03', '11:00'))] })
    expect(build(s, NOW, { mode: 'keep', taskIds: ['mine'] }).busy).toEqual([{ start: ms('2026-12-03', '10:00'), end: ms('2026-12-03', '11:00') }])
  })

  it('merges touching and overlapping busy items', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [makeTask('t')],
      events: [makeEvent('a', { start: at('2026-12-03', '10:00'), end: at('2026-12-03', '11:00') }), makeEvent('b', { start: at('2026-12-03', '11:00'), end: at('2026-12-03', '12:00') }), makeEvent('c', { start: at('2026-12-03', '11:30'), end: at('2026-12-03', '12:30') })],
    })
    expect(build(s, NOW).busy).toEqual([{ start: ms('2026-12-03', '10:00'), end: ms('2026-12-03', '12:30') }])
  })

  it('only looks inside [now, horizon): earlier events do not matter', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('t')], events: [makeEvent('past', { start: at('2026-12-01', '10:00'), end: at('2026-12-01', '11:00') })] })
    expect(build(s, NOW).busy).toEqual([])
  })
})

describe('AT-38 recurrence truncation never silently omits busy time', () => {
  it('returns an error naming the event and produces no context', () => {
    const daily = makeEvent('daily', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '11:00'), recurrence: { frequency: 'daily', interval: 1 } })
    const s = withItems(baseSnapshot(), { tasks: [makeTask('t', { deadline: at('2026-12-31', '17:00') })], events: [daily] })
    const result = buildContext(s, NOW, KEEP, { maxOccurrences: 5 })
    expect(result).toEqual({ ok: false, error: { code: 'incomplete-busy-time', eventIds: ['daily'] } })
  })

  it('does not truncate a daily event across the full 182-day horizon with the real limit', () => {
    const daily = makeEvent('daily', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '11:00'), recurrence: { frequency: 'daily', interval: 1 } })
    const s = withItems(baseSnapshot(), { tasks: [makeTask('t', { deadline: at('2027-12-31', '17:00') })], events: [daily] })
    const c = build(s, NOW)
    expect(c.horizon.capped).toBe(true)
    expect(c.busy.length).toBe(182)
  })
})

describe('AT-38 horizon', () => {
  it('ends at the latest eligible deadline when that is sooner than 182 days', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('a', { deadline: at('2026-12-03', '10:00') }), makeTask('b', { deadline: at('2026-12-10', '10:00') })] })
    const c = build(s, NOW)
    expect(c.horizon).toEqual({ start: ms('2026-12-02', '09:00'), end: ms('2026-12-10', '10:00'), capped: false })
    expect(task(c, 'b').beyondHorizon).toBe(false)
  })

  it('caps at local midnight 182 days out and flags tasks that reach beyond it', () => {
    // Today is 2026-12-02, so the cap is local midnight 2027-06-02 (182 days later).
    const cap = ms('2027-06-02', '00:00')
    const s = withItems(baseSnapshot(), { tasks: [makeTask('in', { deadline: at('2027-06-01', '10:00') }), makeTask('edge', { deadline: at('2027-06-02', '00:00') }), makeTask('out', { deadline: at('2027-06-02', '00:01') })] })
    const c = build(s, NOW)
    expect(c.horizon).toEqual({ start: ms('2026-12-02', '09:00'), end: cap, capped: true })
    expect(task(c, 'in').beyondHorizon).toBe(false)
    expect(task(c, 'edge').beyondHorizon).toBe(false)
    expect(task(c, 'out').beyondHorizon).toBe(true)
    expect(task(c, 'out').window).toEqual({ start: ms('2026-12-02', '09:00'), end: cap })
  })

  it('rounds now up to the grid and never starts before it', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('t')] })
    const c = build(s, clock('2026-12-02', '09:07'))
    expect(c.nowRounded).toBe(ms('2026-12-02', '09:15'))
    expect(c.horizon.start).toBe(ms('2026-12-02', '09:15'))
    expect(task(c, 't').window?.start).toBe(ms('2026-12-02', '09:15'))
  })

  it('builds an empty context cheaply when nothing is eligible', () => {
    const c = build(baseSnapshot(), NOW)
    expect(c.tasks).toEqual([])
    expect(c.busy).toEqual([])
  })
})

describe('FR-010 usable time on the study fixture', () => {
  const demo = buildDemoSnapshot()
  const monday = clock('2026-11-30', '06:00')

  it('derives usable minutes per task from windows, deadline and fixed events', () => {
    const c = build(demo, monday)
    expect(c.tasks.map((t) => t.task.id)).toEqual(['demo-task-assignment', 'demo-task-grocery', 'demo-task-gym', 'demo-task-study'])
    // Study (Fri 10:00): Mon 630 + Tue 840 + Wed 750 + Thu 840 + Fri 60.
    expect(minutesOf(task(c, 'demo-task-study').usable)).toBe(3120)
    // Grocery (Tue 17:00): Mon 630 + Tue 7:00-10:30 and 12:00-17:00.
    expect(minutesOf(task(c, 'demo-task-grocery').usable)).toBe(630 + 210 + 300)
    expect(task(c, 'demo-task-study')).toMatchObject({ needMinutes: 180, targetMinutes: 180, preservedMinutes: 0, beyondHorizon: false })
  })

  it('reports startable runs aligned to the grid', () => {
    const c = build(demo, clock('2026-11-30', '06:05'))
    const t = task(c, 'demo-task-grocery')
    expect(t.startable[0]?.start).toBe(ms('2026-11-30', '07:00'))
    for (const run of t.startable) expect(run.start % (15 * 60_000)).toBe(0)
  })

  it('expires deadlines honestly when the clock is past them (hardcoded study dates)', () => {
    const c = build(demo, clock('2026-12-02', '09:00'))
    expect(c.excluded.find((e) => e.taskId === 'demo-task-grocery')?.reason).toBe('deadline-passed')
    const later = build(demo, clock('2026-12-07', '09:00'))
    expect(later.tasks).toEqual([])
    expect(later.excluded.every((e) => e.reason === 'deadline-passed')).toBe(true)
  })

  it('is identical when built twice and does not change the fixture', () => {
    const before = JSON.stringify(demo)
    expect(JSON.stringify(build(demo, monday))).toBe(JSON.stringify(build(demo, monday)))
    expect(JSON.stringify(demo)).toBe(before)
  })
})

