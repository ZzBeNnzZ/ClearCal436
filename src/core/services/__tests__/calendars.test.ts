import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import type { AppSnapshot } from '../../model/types'
import { busyIntervals } from '../../schedule/busy'
import { buildDayAgenda } from '../../agenda/agenda'
import { calendarItemCount, createCalendar, deleteCalendar, renameCalendar, setAllCalendarsVisible, setCalendarCategory, setCalendarVisible } from '../calendars'
import type { SnapshotCommand } from '../command'

function apply(s: AppSnapshot, cmd: SnapshotCommand): AppSnapshot {
  const r = cmd(s)
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.value
}

describe('AT-04 calendar management', () => {
  const demo = buildDemoSnapshot()
  const withException: AppSnapshot = {
    ...demo,
    recurrenceExceptions: [{ eventId: 'demo-evt-class12', originalOccurrenceKey: '2026-12-02T14:00:00.000Z', cancelled: true }],
  }

  it('creates a visible calendar', () => {
    const s = apply(demo, createCalendar('Lab', 'cat-class', 'cal-lab'))
    expect(s.calendars.at(-1)).toEqual({ id: 'cal-lab', name: 'Lab', categoryId: 'cat-class', source: 'local' })
    expect(s.preferences.visibleCalendarIds).toContain('cal-lab')
  })

  it('rejects duplicate and empty names', () => {
    const dup = createCalendar('class', 'cat-class', 'x')(demo)
    expect(dup.ok).toBe(false)
    if (!dup.ok) expect(dup.error[0]?.message).toBe('A calendar with this name already exists')
    expect(createCalendar('   ', 'cat-class', 'x')(demo).ok).toBe(false)
    expect(renameCalendar('demo-cal-class', 'Work')(demo).ok).toBe(false)
  })

  it('renames and recategorizes without touching items', () => {
    const s = apply(apply(demo, renameCalendar('demo-cal-class', 'Lectures')), setCalendarCategory('demo-cal-class', 'cat-homework'))
    expect(s.calendars.find((c) => c.id === 'demo-cal-class')).toMatchObject({ name: 'Lectures', categoryId: 'cat-homework' })
    expect(s.fixedEvents).toEqual(demo.fixedEvents)
  })

  it('hides and shows a calendar without changing stored items', () => {
    const hidden = apply(demo, setCalendarVisible('demo-cal-work', false))
    expect(hidden.preferences.visibleCalendarIds).not.toContain('demo-cal-work')
    expect(hidden.fixedEvents).toEqual(demo.fixedEvents)
    expect(apply(hidden, setCalendarVisible('demo-cal-work', true)).preferences.visibleCalendarIds).toContain('demo-cal-work')
  })

  it('counts the items in a calendar', () => {
    expect(calendarItemCount(demo, 'demo-cal-class')).toBe(2)
    expect(calendarItemCount(demo, 'demo-cal-homework')).toBe(2)
  })

  it('moves items to another calendar when deleting', () => {
    const s = apply(withException, deleteCalendar('demo-cal-class', { kind: 'move', targetCalendarId: 'demo-cal-homework' }))
    expect(s.calendars.some((c) => c.id === 'demo-cal-class')).toBe(false)
    expect(s.fixedEvents.filter((e) => e.calendarId === 'demo-cal-homework').map((e) => e.id)).toEqual(['demo-evt-class12', 'demo-evt-class34'])
    expect(s.recurrenceExceptions).toHaveLength(1)
    expect(s.preferences.visibleCalendarIds).not.toContain('demo-cal-class')
  })

  it('deletes items and their exceptions when asked', () => {
    const s = apply(withException, deleteCalendar('demo-cal-class', { kind: 'delete-items' }))
    expect(s.fixedEvents.some((e) => e.calendarId === 'demo-cal-class')).toBe(false)
    expect(s.recurrenceExceptions).toHaveLength(0)
    expect(s.fixedEvents).toHaveLength(2)
  })

  it('refuses invalid deletes', () => {
    expect(deleteCalendar('ghost', { kind: 'delete-items' })(demo).ok).toBe(false)
    expect(deleteCalendar('demo-cal-class', { kind: 'move', targetCalendarId: 'demo-cal-class' })(demo).ok).toBe(false)
    expect(deleteCalendar('demo-cal-class', { kind: 'move', targetCalendarId: 'ghost' })(demo).ok).toBe(false)
  })
})

describe('FR-004 bulk calendar visibility and scheduling', () => {
  const demo = buildDemoSnapshot()
  const allIds = demo.calendars.map((c) => c.id)

  it('shows and hides every calendar in one command without touching stored items', () => {
    const none = apply(demo, setAllCalendarsVisible(false))
    expect(none.preferences.visibleCalendarIds).toEqual([])
    expect(none.calendars).toBe(demo.calendars)
    expect(none.fixedEvents).toBe(demo.fixedEvents)
    expect(none.flexibleTasks).toBe(demo.flexibleTasks)
    expect(apply(none, setAllCalendarsVisible(true)).preferences.visibleCalendarIds).toEqual(allIds)
    expect(apply(demo, setAllCalendarsVisible(true)).preferences.visibleCalendarIds).toEqual(allIds)
  })

  it('works with no calendars', () => {
    const empty = { ...demo, calendars: [], fixedEvents: [], flexibleTasks: [], taskBlocks: [], recurrenceExceptions: [], preferences: { ...demo.preferences, visibleCalendarIds: [] } }
    expect(apply(empty, setAllCalendarsVisible(true)).preferences.visibleCalendarIds).toEqual([])
  })

  it('never changes busy time or free gaps: hidden calendars still count for scheduling (SPEC §4.2)', () => {
    const range = { start: '2026-11-30T00:00:00.000Z', end: '2026-12-07T00:00:00.000Z' }
    const hidden = apply(demo, setAllCalendarsVisible(false))
    expect(busyIntervals(hidden, range)).toEqual(busyIntervals(demo, range))
    expect(buildDayAgenda(hidden, '2026-11-30').freeGaps).toEqual(buildDayAgenda(demo, '2026-11-30').freeGaps)
    expect(buildDayAgenda(hidden, '2026-11-30').timed).toEqual([])
  })

  it('still offers a calendar for new events and tasks when none is visible', async () => {
    const { emptyDraft } = await import('../events')
    const { emptyTaskDraft } = await import('../tasks')
    const hidden = apply(demo, setAllCalendarsVisible(false))
    expect(emptyDraft('2026-12-02', hidden).calendarId).toBe(demo.calendars[0]?.id)
    expect(emptyTaskDraft('2026-12-02', hidden).calendarId).toBe(demo.calendars[0]?.id)
  })
})
