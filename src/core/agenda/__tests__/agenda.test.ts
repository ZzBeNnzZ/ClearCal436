import { must } from '../../../test/must'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import type { AppSnapshot, FixedEvent } from '../../model/types'
import { buildDayAgenda, itemsInRange } from '../agenda'

const CHI = 'America/Chicago'

function withEvent(s: AppSnapshot, e: Partial<FixedEvent> & Pick<FixedEvent, 'id' | 'title' | 'span'>): AppSnapshot {
  const event: FixedEvent = {
    type: 'fixed',
    calendarId: 'demo-cal-personal',
    categoryId: 'cat-personal',
    priority: 'unlisted',
    tags: [],
    createdAt: '2026-11-30T06:00:00.000Z',
    updatedAt: '2026-11-30T06:00:00.000Z',
    busy: true,
    ...e,
  }
  return { ...s, fixedEvents: [...s.fixedEvents, event] }
}

const gaps = (s: AppSnapshot, date: string) => buildDayAgenda(s, date).freeGaps.map((g) => [g.start, g.end])

describe('AT-02 day agenda', () => {
  const demo = buildDemoSnapshot()

  it('orders Monday items by start time with free gaps between them', () => {
    const day = buildDayAgenda(demo, '2026-11-30')
    expect(day.timed.map((i) => i.title)).toEqual(['Class 1, 2', 'Club Meeting', 'Job'])
    expect(gaps(demo, '2026-11-30')).toEqual([
      ['2026-11-30T13:00:00.000Z', '2026-11-30T14:00:00.000Z'],
      ['2026-11-30T17:00:00.000Z', '2026-12-01T00:00:00.000Z'],
      ['2026-12-01T03:30:00.000Z', '2026-12-01T06:00:00.000Z'],
    ])
  })

  it('lists Tuesday items', () => {
    expect(buildDayAgenda(demo, '2026-12-01').timed.map((i) => i.title)).toEqual(['Class 3, 4', 'Job'])
  })

  it('hides items of hidden calendars but still treats them as busy', () => {
    const hidden = { ...demo, preferences: { ...demo.preferences, visibleCalendarIds: demo.preferences.visibleCalendarIds.filter((id) => id !== 'demo-cal-work') } }
    expect(buildDayAgenda(hidden, '2026-11-30').timed.map((i) => i.title)).toEqual(['Class 1, 2', 'Club Meeting'])
    expect(gaps(hidden, '2026-11-30')).toEqual(gaps(demo, '2026-11-30'))
  })

  it('does not split free time around events marked free', () => {
    const s = withEvent(demo, { id: 'free', title: 'Coffee', busy: false, span: { allDay: false, start: '2026-11-30T19:00:00.000Z', end: '2026-11-30T19:30:00.000Z', timeZone: CHI } })
    expect(buildDayAgenda(s, '2026-11-30').timed.map((i) => i.title)).toContain('Coffee')
    expect(gaps(s, '2026-11-30')).toEqual(gaps(demo, '2026-11-30'))
  })

  it('groups all-day items separately', () => {
    const s = withEvent(demo, { id: 'ad', title: 'Holiday', busy: false, span: { allDay: true, startDate: '2026-11-30', endDateExclusive: '2026-12-01', timeZone: CHI } })
    const day = buildDayAgenda(s, '2026-11-30')
    expect(day.allDay.map((i) => i.title)).toEqual(['Holiday'])
    expect(day.timed.map((i) => i.title)).not.toContain('Holiday')
  })

  it('shows an event that crosses midnight on both days', () => {
    const s = withEvent(demo, { id: 'late', title: 'Concert', span: { allDay: false, start: '2026-12-06T03:00:00.000Z', end: '2026-12-06T06:30:00.000Z', timeZone: CHI } })
    const map = itemsInRange(s, '2026-12-05', '2026-12-07', { visibleOnly: true })
    expect(map.get('2026-12-05')?.map((i) => i.title)).toContain('Concert')
    expect(map.get('2026-12-06')?.map((i) => i.title)).toContain('Concert')
  })

  it('returns every date of a month range', () => {
    const map = itemsInRange(demo, '2026-12-01', '2027-01-01', { visibleOnly: true })
    expect(map.size).toBe(31)
    expect(map.get('2026-12-07')).toHaveLength(3)
    expect(map.get('2026-12-13')).toEqual([])
  })

  it('keeps the full 17-hour window on the DST fall-back day', () => {
    const day = buildDayAgenda(demo, '2026-11-01')
    const total = day.freeGaps.reduce((sum, g) => sum + Date.parse(g.end) - Date.parse(g.start), 0)
    expect(total).toBe(17 * 3_600_000)
  })
})

describe('AT-09 task blocks in the agenda', () => {
  it('shows chronological block numbers and subtracts hidden blocks from free gaps', () => {
    const s = buildDemoSnapshot()
    const task = must(s.flexibleTasks[0])
    const start = '2026-11-30T18:00:00.000Z'
    const end = '2026-11-30T19:00:00.000Z'
    s.taskBlocks = [
      { id: 'later', taskId: task.id, start: '2026-12-01T18:00:00.000Z', end: '2026-12-01T19:00:00.000Z' },
      { id: 'earlier', taskId: task.id, start, end },
    ]
    expect(buildDayAgenda(s, '2026-11-30').timed.find((i) => i.kind === 'block')).toMatchObject({ blockIndex: 1, blockCount: 2, taskId: task.id, blockId: 'earlier', task, start, end })
    s.preferences.visibleCalendarIds = []
    const hidden = buildDayAgenda(s, '2026-11-30')
    expect(hidden.timed).toHaveLength(0)
    expect(hidden.freeGaps).toContainEqual({ start: '2026-11-30T17:00:00.000Z', end: start })
    expect(hidden.freeGaps).toContainEqual({ start: end, end: '2026-12-01T00:00:00.000Z' })
  })
})

describe('AT-38 expandAgenda reports truncated events', () => {
  it('returns the same items as agendaItems plus the truncated event ids', async () => {
    const { makeEvent, at, baseSnapshot, withItems } = await import('../../../test/builders')
    const { agendaItems, expandAgenda } = await import('../items')
    const daily = makeEvent('daily', { start: at('2026-12-01', '10:00'), end: at('2026-12-01', '11:00'), recurrence: { frequency: 'daily', interval: 1 } })
    const snapshot = withItems(baseSnapshot(), { events: [daily] })
    const range = { start: at('2026-12-01', '00:00'), end: at('2026-12-31', '00:00') }
    const normal = expandAgenda(snapshot, range)
    expect(normal.truncatedEventIds).toEqual([])
    expect(normal.items).toEqual(agendaItems(snapshot, range))
    expect(expandAgenda(snapshot, range, { maxOccurrences: 4 }).truncatedEventIds).toEqual(['daily'])
  })
})

