import { parseSnapshot } from '../../../core/model/schemas'
import { createEmptySnapshot } from '../../../core/model/defaults'
import { buildDemoSnapshot } from '../demoSchedule'

describe('AT-24 demo workspace', () => {
  const demo = buildDemoSnapshot()

  it('is a valid snapshot', () => {
    expect(parseSnapshot(demo).ok).toBe(true)
  })

  it('has one calendar per demo category, all visible', () => {
    expect(demo.calendars.map((c) => c.name)).toEqual(['Class', 'Homework', 'Meetings', 'Personal', 'Exercise', 'Work'])
    expect(demo.preferences.visibleCalendarIds).toEqual(demo.calendars.map((c) => c.id))
    expect(demo.preferences.timeZone).toBe('America/Chicago')
  })

  it('stores one weekly recurring series per fixed commitment (SPEC §10.1)', () => {
    const summary = demo.fixedEvents.map((e) => ({
      title: e.title,
      weekdays: e.recurrence?.weekdays,
      frequency: e.recurrence?.frequency,
      untilDate: e.recurrence?.untilDate,
    }))
    expect(summary).toEqual([
      { title: 'Class 1, 2', weekdays: [1, 3, 5], frequency: 'weekly', untilDate: undefined },
      { title: 'Class 3, 4', weekdays: [2, 4], frequency: 'weekly', untilDate: undefined },
      { title: 'Club Meeting', weekdays: [1], frequency: 'weekly', untilDate: undefined },
      { title: 'Job', weekdays: [1, 2, 3, 4, 5], frequency: 'weekly', untilDate: undefined },
    ])
  })

  it('anchors the first occurrences in the Chicago sample week', () => {
    const spans = Object.fromEntries(demo.fixedEvents.map((e) => [e.title, e.span]))
    expect(spans['Class 1, 2']).toMatchObject({ allDay: false, start: '2026-11-30T14:00:00.000Z', end: '2026-11-30T17:00:00.000Z' })
    expect(spans['Class 3, 4']).toMatchObject({ start: '2026-12-01T16:30:00.000Z', end: '2026-12-01T18:00:00.000Z' })
    expect(spans['Club Meeting']).toMatchObject({ start: '2026-12-01T00:00:00.000Z', end: '2026-12-01T02:00:00.000Z' })
    expect(spans['Job']).toMatchObject({ start: '2026-12-01T02:00:00.000Z', end: '2026-12-01T03:30:00.000Z' })
  })

  it('has the four flexible tasks with spec durations and deadlines, unscheduled and unprioritized', () => {
    const tasks = demo.flexibleTasks.map((t) => [t.title, t.durationMinutes, t.deadline, t.priority])
    expect(tasks).toEqual([
      ['Study for a test', 180, '2026-12-04T16:00:00.000Z', 'unlisted'],
      ['Gym', 180, '2026-12-07T02:00:00.000Z', 'unlisted'],
      ['Grocery Shopping', 60, '2026-12-01T23:00:00.000Z', 'unlisted'],
      ['Assignment', 120, '2026-12-03T05:59:00.000Z', 'unlisted'],
    ])
    expect(demo.flexibleTasks.every((t) => t.earliestStart === '2026-11-30T06:00:00.000Z')).toBe(true)
    expect(demo.taskBlocks).toHaveLength(0)
  })

  it('is deterministic across builds', () => {
    expect(buildDemoSnapshot()).toEqual(buildDemoSnapshot())
  })

  it('differs from the blank workspace, which has no events or tasks', () => {
    const blank = createEmptySnapshot('America/Chicago')
    expect(blank.fixedEvents).toHaveLength(0)
    expect(blank.flexibleTasks).toHaveLength(0)
  })
})
