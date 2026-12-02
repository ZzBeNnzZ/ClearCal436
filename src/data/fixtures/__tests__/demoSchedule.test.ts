import { parseSnapshot } from '../../../core/model/schemas'
import { createEmptySnapshot } from '../../../core/model/defaults'
import { MemoryRepository } from '../../repository/MemoryRepository'
import { generateCandidatesFor } from '../../../core/scheduling/generate'
import { localDateOf } from '../../../core/time/dates'
import { buildDemoSnapshot, demoAnchorFor } from '../demoSchedule'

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

describe('ADR-042 study fixture anchoring', () => {
  it('anchors on the first Monday on or after today', () => {
    expect(demoAnchorFor('2026-11-30')).toBe('2026-11-30') // a Monday is its own anchor
    expect(demoAnchorFor('2026-12-01')).toBe('2026-12-07') // Tuesday
    expect(demoAnchorFor('2026-12-02')).toBe('2026-12-07')
    expect(demoAnchorFor('2026-12-06')).toBe('2026-12-07') // Sunday
    expect(demoAnchorFor('2027-03-12')).toBe('2027-03-15')
  })

  it('shifts every date by whole weeks and keeps the same weekdays and times', () => {
    const base = buildDemoSnapshot()
    const shifted = buildDemoSnapshot('2027-03-15') // 15 weeks later, across the March DST change
    expect(shifted.flexibleTasks.map((t) => [t.title, t.durationMinutes, t.priority])).toEqual(base.flexibleTasks.map((t) => [t.title, t.durationMinutes, t.priority]))
    expect(shifted.fixedEvents.map((e) => [e.title, e.recurrence])).toEqual(base.fixedEvents.map((e) => [e.title, e.recurrence]))
    const local = (iso: string) => new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Chicago', weekday: 'short', hour12: false, hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit' })
    for (const [a, b] of [
      [base.flexibleTasks[0]?.deadline, shifted.flexibleTasks[0]?.deadline],
      [base.fixedEvents[0]?.span, shifted.fixedEvents[0]?.span],
    ] as const) {
      const x = typeof a === 'string' ? a : (a as { start: string }).start
      const y = typeof b === 'string' ? b : (b as { start: string }).start
      expect(local(y).slice(0, 4)).toBe(local(x).slice(0, 4)) // weekday
      expect(local(y).slice(-5)).toBe(local(x).slice(-5)) // wall-clock time survives DST
    }
    expect(shifted.flexibleTasks.map((t) => t.deadline)).toEqual(['2027-03-19T15:00:00.000Z', '2027-03-22T01:00:00.000Z', '2027-03-16T22:00:00.000Z', '2027-03-18T04:59:00.000Z'])
    expect(shifted.flexibleTasks.every((t) => t.earliestStart === '2027-03-15T05:00:00.000Z')).toBe(true)
  })

  it('the default build is the original sample week, so existing fixtures are unchanged', () => {
    expect(buildDemoSnapshot('2026-11-30')).toEqual(buildDemoSnapshot())
  })

  it('refuses an anchor that is not a Monday', () => {
    expect(() => buildDemoSnapshot('2026-12-01')).toThrow(/Monday/)
  })

  it('every shifted fixture is a valid snapshot', () => {
    for (const anchor of ['2026-12-07', '2027-03-15', '2028-02-28', '2030-06-03']) expect(parseSnapshot(buildDemoSnapshot(anchor)).ok).toBe(true)
  })

  it('the repository seeds the sample week relative to the injected date, so it never expires', async () => {
    for (const [today, anchor] of [['2026-12-02', '2026-12-07'], ['2027-06-10', '2027-06-14'], ['2026-11-30', '2026-11-30']] as const) {
      const repository = new MemoryRepository({ timeZone: 'America/Chicago', today: () => today })
      const seeded = await repository.reset('demo')
      expect(seeded).toMatchObject({ flexibleTasks: buildDemoSnapshot(anchor).flexibleTasks })
      expect(seeded.fixedEvents.map((e) => e.span)).toEqual(buildDemoSnapshot(anchor).fixedEvents.map((e) => e.span))
    }
  })

  it('all four study tasks stay schedulable whenever the prototype is opened', () => {
    for (const iso of ['2026-11-30T15:00:00.000Z', '2026-12-02T15:00:00.000Z', '2027-02-17T20:00:00.000Z', '2027-09-06T01:00:00.000Z']) {
      const now = new Date(iso)
      const today = localDateOf(iso, 'America/Chicago')
      const result = generateCandidatesFor(buildDemoSnapshot(demoAnchorFor(today)), now, { mode: 'keep' })
      expect(result.ok).toBe(true)
      if (!result.ok) continue
      expect(result.value.excluded).toEqual([])
      expect(result.value.candidates.some((c) => c.complete), iso).toBe(true)
    }
  })
})
