import type { FixedEvent, RecurrenceException } from '../../model/types'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { expandEvent } from '../expand'

const CHI = 'America/Chicago'
const demo = buildDemoSnapshot()
const byTitle = (title: string): FixedEvent => {
  const e = demo.fixedEvents.find((x) => x.title === title)
  if (!e) throw new Error(title)
  return e
}
const sampleWeek = { start: '2026-11-30T06:00:00.000Z', end: '2026-12-07T06:00:00.000Z' }
const starts = (event: FixedEvent, range = sampleWeek, exceptions: RecurrenceException[] = []) =>
  expandEvent(event, exceptions, range).occurrences.map((o) => o.start)

function timed(overrides: Partial<FixedEvent> & Pick<FixedEvent, 'span'>): FixedEvent {
  return {
    id: 'e1',
    type: 'fixed',
    calendarId: 'c',
    categoryId: 'cat-class',
    title: 'Test',
    priority: 'unlisted',
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    busy: true,
    ...overrides,
  }
}

describe('AT-10 recurrence expansion', () => {
  it('expands Mon/Wed/Fri classes in the sample week', () => {
    expect(starts(byTitle('Class 1, 2'))).toEqual(['2026-11-30T14:00:00.000Z', '2026-12-02T14:00:00.000Z', '2026-12-04T14:00:00.000Z'])
  })

  it('expands weekday jobs five times', () => {
    expect(starts(byTitle('Job'))).toHaveLength(5)
  })

  it('keeps local wall-clock time across the DST change', () => {
    const e = timed({
      span: { allDay: false, start: '2026-10-19T13:00:00.000Z', end: '2026-10-19T14:00:00.000Z', timeZone: CHI },
      recurrence: { frequency: 'weekly', interval: 1, weekdays: [1] },
    })
    expect(starts(e, { start: '2026-10-19T05:00:00.000Z', end: '2026-11-10T06:00:00.000Z' })).toEqual([
      '2026-10-19T13:00:00.000Z',
      '2026-10-26T13:00:00.000Z',
      '2026-11-02T14:00:00.000Z',
      '2026-11-09T14:00:00.000Z',
    ])
  })

  it('stops after a count and on an inclusive until date', () => {
    const base = byTitle('Class 1, 2')
    expect(starts({ ...base, recurrence: { frequency: 'weekly', interval: 1, weekdays: [1, 3, 5], count: 2 } })).toHaveLength(2)
    expect(starts({ ...base, recurrence: { frequency: 'weekly', interval: 1, weekdays: [1, 3, 5], untilDate: '2026-12-02' } })).toEqual([
      '2026-11-30T14:00:00.000Z',
      '2026-12-02T14:00:00.000Z',
    ])
  })

  it('repeats every other week with an interval', () => {
    const e = timed({
      span: { allDay: false, start: '2026-12-03T21:00:00.000Z', end: '2026-12-03T22:00:00.000Z', timeZone: CHI },
      recurrence: { frequency: 'weekly', interval: 2, weekdays: [4] },
    })
    expect(starts(e, { start: '2026-11-30T06:00:00.000Z', end: '2026-12-28T06:00:00.000Z' })).toEqual([
      '2026-12-03T21:00:00.000Z',
      '2026-12-17T21:00:00.000Z',
    ])
  })

  it('repeats daily', () => {
    const e = timed({
      span: { allDay: false, start: '2026-12-01T15:00:00.000Z', end: '2026-12-01T15:15:00.000Z', timeZone: CHI },
      recurrence: { frequency: 'daily', interval: 1 },
    })
    expect(starts(e, { start: '2026-12-01T06:00:00.000Z', end: '2026-12-04T06:00:00.000Z' })).toHaveLength(3)
  })

  it('keeps all-day occurrences on their local dates', () => {
    const e = timed({
      span: { allDay: true, startDate: '2026-12-01', endDateExclusive: '2026-12-02', timeZone: CHI },
      recurrence: { frequency: 'weekly', interval: 1 },
    })
    const occ = expandEvent(e, [], { start: '2026-11-30T06:00:00.000Z', end: '2026-12-15T06:00:00.000Z' }).occurrences
    expect(occ.map((o) => o.startDate)).toEqual(['2026-12-01', '2026-12-08'])
    expect(occ.map((o) => o.key)).toEqual(['2026-12-01', '2026-12-08'])
    expect(occ[0]?.endDateExclusive).toBe('2026-12-02')
  })

  it('removes a cancelled occurrence', () => {
    const exc: RecurrenceException = { eventId: 'demo-evt-class12', originalOccurrenceKey: '2026-12-02T14:00:00.000Z', cancelled: true }
    expect(starts(byTitle('Class 1, 2'), sampleWeek, [exc])).toEqual(['2026-11-30T14:00:00.000Z', '2026-12-04T14:00:00.000Z'])
  })

  it('moves an overridden occurrence but keeps its original key', () => {
    const exc: RecurrenceException = {
      eventId: 'demo-evt-class12',
      originalOccurrenceKey: '2026-12-02T14:00:00.000Z',
      cancelled: false,
      override: { title: 'Class (moved)', span: { allDay: false, start: '2026-12-02T21:00:00.000Z', end: '2026-12-02T22:00:00.000Z', timeZone: CHI } },
    }
    const moved = expandEvent(byTitle('Class 1, 2'), [exc], sampleWeek).occurrences.find((o) => o.isException)
    expect(moved?.start).toBe('2026-12-02T21:00:00.000Z')
    expect(moved?.key).toBe('2026-12-02T14:00:00.000Z')
    expect(moved?.event.title).toBe('Class (moved)')
  })

  it('returns a single non-recurring event only when it overlaps the range', () => {
    const e = timed({ span: { allDay: false, start: '2026-12-01T15:00:00.000Z', end: '2026-12-01T16:00:00.000Z', timeZone: CHI } })
    expect(starts(e)).toEqual(['2026-12-01T15:00:00.000Z'])
    expect(starts(e, { start: '2026-12-02T06:00:00.000Z', end: '2026-12-03T06:00:00.000Z' })).toEqual([])
  })

  it('excludes an occurrence that ends exactly at the range start', () => {
    const e = timed({ span: { allDay: false, start: '2026-12-01T15:00:00.000Z', end: '2026-12-01T16:00:00.000Z', timeZone: CHI } })
    expect(starts(e, { start: '2026-12-01T16:00:00.000Z', end: '2026-12-02T00:00:00.000Z' })).toEqual([])
  })

  it('caps expansion and reports truncation', () => {
    const e = timed({
      span: { allDay: false, start: '2026-01-01T15:00:00.000Z', end: '2026-01-01T16:00:00.000Z', timeZone: CHI },
      recurrence: { frequency: 'daily', interval: 1 },
    })
    const result = expandEvent(e, [], { start: '2026-01-01T00:00:00.000Z', end: '2036-01-01T00:00:00.000Z' })
    expect(result.truncated).toBe(true)
    expect(result.occurrences).toHaveLength(1000)
  })
})

describe('AT-40 occurrence limit parameter', () => {
  it('reports truncation at a custom limit and keeps the default limit unchanged', async () => {
    const { makeEvent, at } = await import('../../../test/builders')
    const daily = makeEvent('d', { start: at('2026-12-01', '10:00'), end: at('2026-12-01', '11:00'), recurrence: { frequency: 'daily', interval: 1 } })
    const range = { start: at('2026-12-01', '00:00'), end: at('2026-12-31', '00:00') }
    const limited = expandEvent(daily, [], range, 5)
    expect(limited.truncated).toBe(true)
    expect(limited.occurrences).toHaveLength(5)
    const full = expandEvent(daily, [], range)
    expect(full.truncated).toBe(false)
    expect(full.occurrences).toHaveLength(30)
  })
})

