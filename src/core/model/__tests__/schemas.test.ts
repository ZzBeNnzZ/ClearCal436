import { parseSnapshot } from '../schemas'
import { createEmptySnapshot } from '../defaults'
import type { AppSnapshot, FixedEvent, FlexibleTask, TaskBlock } from '../types'

const NOW = '2026-11-30T12:00:00.000Z'

function baseWithCalendar(): AppSnapshot {
  const s = createEmptySnapshot('America/Chicago')
  return {
    ...s,
    calendars: [{ id: 'cal-1', name: 'Class', categoryId: 'cat-class', source: 'local' }],
    preferences: { ...s.preferences, visibleCalendarIds: ['cal-1'] },
  }
}

function fixedEvent(overrides: Partial<FixedEvent> = {}): FixedEvent {
  return {
    id: 'evt-1',
    type: 'fixed',
    calendarId: 'cal-1',
    categoryId: 'cat-class',
    title: 'Class 1, 2',
    priority: 'unlisted',
    tags: [],
    createdAt: NOW,
    updatedAt: NOW,
    busy: true,
    span: { allDay: false, start: '2026-11-30T14:00:00.000Z', end: '2026-11-30T17:00:00.000Z', timeZone: 'America/Chicago' },
    ...overrides,
  }
}

function flexibleTask(overrides: Partial<FlexibleTask> = {}): FlexibleTask {
  return {
    id: 'task-1',
    type: 'flexible',
    calendarId: 'cal-1',
    categoryId: 'cat-homework',
    title: 'Study for a test',
    priority: 'unlisted',
    tags: [],
    createdAt: NOW,
    updatedAt: NOW,
    durationMinutes: 180,
    deadline: '2026-12-04T16:00:00.000Z',
    allowSplit: false,
    ...overrides,
  }
}

function issuesOf(input: unknown) {
  const result = parseSnapshot(input)
  if (result.ok) throw new Error('expected validation to fail')
  return result.error
}

describe('AT-21 snapshot validation', () => {
  it('accepts an empty snapshot with the default 7 AM–midnight scheduling window', () => {
    const result = parseSnapshot(createEmptySnapshot('America/Chicago'))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.schemaVersion).toBe(1)
    expect(result.value.revision).toBe(0)
    expect(result.value.preferences.schedulingWindows).toEqual([
      { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '07:00', endTime: '24:00' },
    ])
    expect(result.value.preferences.weekStartsOn).toBe(0)
    expect(result.value.preferences.density).toBe('minimal')
  })

  it('accepts saved data that predates the view options preference and treats it as expanded', () => {
    const saved = createEmptySnapshot('America/Chicago')
    const { viewOptionsExpanded: _removed, ...older } = saved.preferences
    const result = parseSnapshot({ ...saved, preferences: older })
    expect(result.ok).toBe(true)
    expect(result.ok && result.value.preferences.viewOptionsExpanded).toBeUndefined()
  })
  it('accepts saved data without the calendars section preference and rejects a non-boolean one', () => {
    const saved = createEmptySnapshot('UTC')
    const { calendarsExpanded: _removed, ...older } = saved.preferences
    expect(saved.preferences.calendarsExpanded).toBe(true)
    expect(parseSnapshot({ ...saved, preferences: older }).ok).toBe(true)
    expect(parseSnapshot({ ...saved, preferences: { ...saved.preferences, calendarsExpanded: 1 } }).ok).toBe(false)
  })
  it('accepts optional task session bounds, saved data without them, and rejects invalid values', () => {
    const base = createEmptySnapshot('UTC')
    const task = { id: 't', type: 'flexible', calendarId: 'c', categoryId: 'cat-other', title: 'T', priority: 'unlisted', tags: [], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', durationMinutes: 120, deadline: '2026-12-05T00:00:00.000Z', allowSplit: true }
    const withCalendar = { ...base, calendars: [{ id: 'c', name: 'C', categoryId: 'cat-other', source: 'local' as const }], preferences: { ...base.preferences, visibleCalendarIds: ['c'] } }
    const parse = (t: object) => parseSnapshot({ ...withCalendar, flexibleTasks: [t] })
    expect(parse(task).ok).toBe(true)
    const bounded = parse({ ...task, minSessionMinutes: 45, maxSessionMinutes: 90 })
    expect(bounded.ok && bounded.value.flexibleTasks[0]).toMatchObject({ minSessionMinutes: 45, maxSessionMinutes: 90 })
    expect(parse({ ...task, minSessionMinutes: 0 }).ok).toBe(false)
    expect(parse({ ...task, maxSessionMinutes: -5 }).ok).toBe(false)
    expect(parse({ ...task, minSessionMinutes: 1.5 }).ok).toBe(false)
  })
  it('rejects a non-boolean view options preference', () => {
    const saved = createEmptySnapshot('UTC')
    expect(parseSnapshot({ ...saved, preferences: { ...saved.preferences, viewOptionsExpanded: 'yes' } }).ok).toBe(false)
  })
  it('ships the seven default categories with stable ids', () => {
    const ids = createEmptySnapshot('UTC').categories.map((c) => c.id)
    expect(ids).toEqual(['cat-class', 'cat-homework', 'cat-meetings', 'cat-personal', 'cat-exercise', 'cat-work', 'cat-other'])
  })

  it('accepts a valid fixed event and flexible task', () => {
    const s = baseWithCalendar()
    expect(parseSnapshot({ ...s, fixedEvents: [fixedEvent()], flexibleTasks: [flexibleTask()] }).ok).toBe(true)
  })

  it('rejects a timed event whose end is not after its start', () => {
    const s = baseWithCalendar()
    const bad = fixedEvent({
      span: { allDay: false, start: '2026-11-30T17:00:00.000Z', end: '2026-11-30T17:00:00.000Z', timeZone: 'America/Chicago' },
    })
    const issues = issuesOf({ ...s, fixedEvents: [bad] })
    expect(issues.some((i) => i.path.includes('span'))).toBe(true)
  })

  it('rejects an all-day span whose exclusive end is not after its start', () => {
    const s = baseWithCalendar()
    const bad = fixedEvent({ span: { allDay: true, startDate: '2026-12-01', endDateExclusive: '2026-12-01', timeZone: 'America/Chicago' } })
    expect(issuesOf({ ...s, fixedEvents: [bad] }).some((i) => i.path.includes('span'))).toBe(true)
  })

  it('rejects a task block with zero duration', () => {
    const s = baseWithCalendar()
    const block: TaskBlock = { id: 'b1', taskId: 'task-1', start: '2026-11-30T17:00:00.000Z', end: '2026-11-30T17:00:00.000Z' }
    expect(issuesOf({ ...s, flexibleTasks: [flexibleTask()], taskBlocks: [block] }).some((i) => i.path.startsWith('taskBlocks.0'))).toBe(true)
  })

  it('rejects a flexible task with zero duration', () => {
    const s = baseWithCalendar()
    expect(issuesOf({ ...s, flexibleTasks: [flexibleTask({ durationMinutes: 0 })] }).length).toBeGreaterThan(0)
  })

  it('rejects an event that references an unknown calendar', () => {
    const s = baseWithCalendar()
    const issues = issuesOf({ ...s, fixedEvents: [fixedEvent({ calendarId: 'missing' })] })
    expect(issues.map((i) => i.path)).toContain('fixedEvents.0.calendarId')
  })

  it('rejects an item that references an unknown category', () => {
    const s = baseWithCalendar()
    const issues = issuesOf({ ...s, fixedEvents: [fixedEvent({ categoryId: 'cat-missing' })] })
    expect(issues.map((i) => i.path)).toContain('fixedEvents.0.categoryId')
  })

  it('rejects a task block that references an unknown task', () => {
    const s = baseWithCalendar()
    const block: TaskBlock = { id: 'b1', taskId: 'nope', start: '2026-11-30T17:00:00.000Z', end: '2026-11-30T18:00:00.000Z' }
    expect(issuesOf({ ...s, taskBlocks: [block] }).map((i) => i.path)).toContain('taskBlocks.0.taskId')
  })

  it('rejects a recurrence exception that references an unknown event', () => {
    const s = baseWithCalendar()
    const exc = { eventId: 'ghost', originalOccurrenceKey: '2026-11-30T14:00:00.000Z', cancelled: true }
    expect(issuesOf({ ...s, recurrenceExceptions: [exc] }).map((i) => i.path)).toContain('recurrenceExceptions.0.eventId')
  })

  it('rejects duplicate ids within a collection', () => {
    const s = baseWithCalendar()
    const issues = issuesOf({ ...s, fixedEvents: [fixedEvent(), fixedEvent()] })
    expect(issues.map((i) => i.path)).toContain('fixedEvents.1.id')
  })

  it('allows 24:00 only as a window end time', () => {
    const s = createEmptySnapshot('UTC')
    const withWindow = (startTime: string, endTime: string) => ({
      ...s,
      preferences: { ...s.preferences, schedulingWindows: [{ daysOfWeek: [1], startTime, endTime }] },
    })
    expect(parseSnapshot(withWindow('07:00', '24:00')).ok).toBe(true)
    expect(parseSnapshot(withWindow('24:00', '24:00')).ok).toBe(false)
    expect(parseSnapshot(withWindow('7:00', '12:00')).ok).toBe(false)
  })

  it('rejects an unsupported schema version with a clear message', () => {
    const issues = issuesOf({ ...createEmptySnapshot('UTC'), schemaVersion: 2 })
    expect(issues.map((i) => i.message)).toContain('Unsupported schema version 2')
  })

  it('returns issues instead of throwing for non-object input', () => {
    expect(() => parseSnapshot('not an object')).not.toThrow()
    expect(parseSnapshot('not an object').ok).toBe(false)
    expect(parseSnapshot(null).ok).toBe(false)
  })
})
