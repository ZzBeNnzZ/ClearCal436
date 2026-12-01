import { must } from '../../../test/must'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import type { TaskBlock } from '../../model/types'
import { busyIntervals, busyItems } from '../busy'
import { formatMinutes, isOverdue, sortTasks, taskProgress, taskStatus } from '../taskStatus'

const demo = buildDemoSnapshot()
const study = must(demo.flexibleTasks[0])
const blocks: TaskBlock[] = [
  { id: 'third', taskId: study.id, start: '2026-12-03T18:00:00Z', end: '2026-12-03T19:00:00Z' },
  { id: 'first', taskId: study.id, start: '2026-12-01T18:00:00Z', end: '2026-12-01T19:00:00Z' },
  { id: 'second', taskId: study.id, start: '2026-12-02T18:00:00Z', end: '2026-12-02T19:00:00Z' },
]

describe('AT-09 task status', () => {
  it.each([
    [0, 'unscheduled', 180],
    [1, 'partial', 120],
    [3, 'scheduled', 0],
  ] as const)('derives status for %i hours scheduled', (count, status, remainingMinutes) => {
    const progress = taskProgress({ ...demo, taskBlocks: blocks.slice(0, count) }, study.id)
    expect(progress).toMatchObject({ scheduledMinutes: count * 60, remainingMinutes })
    expect(taskStatus(study, progress)).toBe(status)
    if (count === 3) expect(progress.blocks.map((block) => block.id)).toEqual(['first', 'second', 'third'])
  })

  it('recognizes completion and overdue at the deadline', () => {
    const completed = { ...study, completedAt: study.deadline }
    expect(isOverdue(study, new Date(study.deadline))).toBe(true)
    expect(isOverdue(study, new Date(Date.parse(study.deadline) - 1))).toBe(false)
    expect(isOverdue(completed, new Date(study.deadline))).toBe(false)
    expect(taskStatus(completed, taskProgress(demo, study.id))).toBe('completed')
  })

  it('orders deadlines, breaking ties by priority, title and id', () => {
    expect(sortTasks(demo.flexibleTasks, demo).map((task) => task.title)).toEqual(['Grocery Shopping', 'Assignment', 'Study for a test', 'Gym'])
    const tasks = [
      { ...study, id: 'z', title: 'B' }, { ...study, id: 'm', title: 'A' }, { ...study, id: 'a', title: 'A' },
      { ...study, id: 'h', title: 'C', priority: 'high' as const },
    ]
    expect(sortTasks(tasks, demo).map((t) => t.id)).toEqual(['h', 'a', 'm', 'z'])
  })

  it('formats whole and mixed durations', () => {
    expect([0, 1, 60, 120, 61].map(formatMinutes)).toEqual(['0 minutes', '1 minute', '1 hour', '2 hours', '1 hour 1 minute'])
  })

  it('merges busy items across hidden calendars and task blocks and supports exclusions', () => {
    const date = '2026-12-01'
    const range = { start: date + 'T15:00:00Z', end: date + 'T22:00:00Z' }
    const snapshot = {
      ...demo,
      fixedEvents: demo.fixedEvents.map((e) => e.title === 'Job' ? { ...e, busy: false } : e),
      preferences: { ...demo.preferences, visibleCalendarIds: [] },
      taskBlocks: blocks,
    }
    expect(busyItems(snapshot, range).map((i) => i.title)).toEqual(['Class 3, 4', study.title])
    expect(busyIntervals(snapshot, range)).toEqual([{ start: Date.parse(date + 'T16:30:00Z'), end: Date.parse(date + 'T19:00:00Z') }])
    for (const opts of [{ excludeBlockId: 'first' }, { excludeTaskId: study.id }]) {
      expect(busyItems(snapshot, range, opts).map((i) => i.title)).toEqual(['Class 3, 4'])
    }
    expect(busyItems(snapshot, { start: '2026-12-02T01:00:00Z', end: '2026-12-02T05:00:00Z' })).toEqual([])
  })
})
