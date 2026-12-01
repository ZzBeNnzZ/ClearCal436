import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import type { AppSnapshot } from '../../model/types'
import { calendarItemCount, createCalendar, deleteCalendar, renameCalendar, setCalendarCategory, setCalendarVisible } from '../calendars'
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
