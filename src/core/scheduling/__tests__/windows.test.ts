import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { must } from '../../../test/must'
import type { FlexibleTask } from '../../model/types'
import { instantFromLocal } from '../../time/dates'
import { effectiveWindowIntervals, roundUpToSlot } from '../windows'

const ZONE = 'America/Chicago'
const at = (date: string, time: string) => Date.parse(instantFromLocal(date, time, ZONE))
const iso = (date: string, time: string) => instantFromLocal(date, time, ZONE)
const now = new Date(iso('2026-11-30', '06:00'))

function studyTask(patch: Partial<FlexibleTask> = {}): FlexibleTask {
  const s = buildDemoSnapshot()
  return { ...must(s.flexibleTasks.find((t) => t.id === 'demo-task-study')), ...patch }
}
const prefs = buildDemoSnapshot().preferences
const untilDeadline = (task: FlexibleTask) => ({ start: now.toISOString(), end: task.deadline })

describe('AT-11 effective windows', () => {
  it('uses the default 7 AM to midnight hours up to the deadline', () => {
    const task = studyTask()
    const windows = effectiveWindowIntervals(task, prefs, now, untilDeadline(task))
    expect(windows[0]).toEqual({ start: at('2026-11-30', '07:00'), end: at('2026-12-01', '00:00') })
    expect(windows.at(-1)).toEqual({ start: at('2026-12-04', '07:00'), end: at('2026-12-04', '10:00') })
    expect(windows).toHaveLength(5)
  })

  it('replaces the defaults with the task’s own hours', () => {
    const task = studyTask({ preferredWindows: [{ daysOfWeek: [1, 3], startTime: '13:00', endTime: '15:00' }] })
    expect(effectiveWindowIntervals(task, prefs, now, untilDeadline(task))).toEqual([
      { start: at('2026-11-30', '13:00'), end: at('2026-11-30', '15:00') },
      { start: at('2026-12-02', '13:00'), end: at('2026-12-02', '15:00') },
    ])
  })

  it('drops days before the earliest start', () => {
    const task = studyTask({ earliestStart: iso('2026-12-02', '00:00') })
    expect(effectiveWindowIntervals(task, prefs, now, untilDeadline(task))[0]?.start).toBe(at('2026-12-02', '07:00'))
  })

  it('lets a midnight deadline end exactly at midnight', () => {
    const task = studyTask({ deadline: iso('2026-12-06', '24:00') })
    const windows = effectiveWindowIntervals(task, prefs, now, untilDeadline(task))
    expect(windows.at(-1)?.end).toBe(Date.parse('2026-12-07T06:00:00.000Z'))
  })

  it('keeps local wall-clock hours on the 25-hour DST day', () => {
    const dstNow = new Date(iso('2026-11-01', '00:00'))
    const task = studyTask({ earliestStart: iso('2026-11-01', '00:00'), deadline: iso('2026-11-02', '00:00') })
    const [window] = effectiveWindowIntervals(task, prefs, dstNow, { start: dstNow.toISOString(), end: task.deadline })
    expect(window).toEqual({ start: at('2026-11-01', '07:00'), end: at('2026-11-02', '00:00') })
    expect(must(window).end - must(window).start).toBe(17 * 3_600_000)
  })

  it('relaxes to whole days starting at the rounded current time', () => {
    const task = studyTask()
    const later = new Date(iso('2026-11-30', '05:07'))
    const windows = effectiveWindowIntervals(task, prefs, later, { start: later.toISOString(), end: task.deadline }, { relax: 'whole-day' })
    expect(windows).toEqual([{ start: at('2026-11-30', '05:15'), end: at('2026-12-04', '10:00') }])
  })

  it('never starts before now rounded up to the next quarter hour', () => {
    expect(roundUpToSlot(new Date(iso('2026-11-30', '12:10')))).toBe(at('2026-11-30', '12:15'))
    expect(roundUpToSlot(new Date(iso('2026-11-30', '12:15')))).toBe(at('2026-11-30', '12:15'))
  })
})
