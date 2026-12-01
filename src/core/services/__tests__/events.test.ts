import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { expandEvent } from '../../recurrence/expand'
import type { AppSnapshot } from '../../model/types'
import { createEvent, deleteEvent, draftFromEvent, emptyDraft, findOverlaps, previewSeriesUpdate, updateEvent, validateEventDraft, type EventDraft } from '../events'

const CHI = 'America/Chicago'
const NOW = '2026-12-02T15:00:00.000Z'
const ctx = { id: 'new-1', now: NOW, timeZone: CHI }
const week = { start: '2026-11-30T06:00:00.000Z', end: '2026-12-07T06:00:00.000Z' }

function ok(result: ReturnType<ReturnType<typeof createEvent>>): AppSnapshot {
  if (!result.ok) throw new Error(JSON.stringify(result.error))
  return result.value
}

function draft(overrides: Partial<EventDraft> = {}): EventDraft {
  return { ...emptyDraft('2026-11-30', buildDemoSnapshot()), title: 'Seminar', startTime: '08:00', endTime: '11:00', ...overrides }
}

const occurrences = (s: AppSnapshot, eventId: string) => {
  const e = s.fixedEvents.find((x) => x.id === eventId)
  if (!e) return []
  return expandEvent(e, s.recurrenceExceptions, week).occurrences
}

describe('AT-07 fixed events', () => {
  const demo = buildDemoSnapshot()

  it('creates an event with UTC span and timestamps', () => {
    const s = ok(createEvent(draft(), ctx)(demo))
    const created = s.fixedEvents.find((e) => e.id === 'new-1')
    expect(created?.span).toEqual({ allDay: false, start: '2026-11-30T14:00:00.000Z', end: '2026-11-30T17:00:00.000Z', timeZone: CHI })
    expect(created?.createdAt).toBe(NOW)
    expect(created?.updatedAt).toBe(NOW)
    expect(created?.recurrence).toBeUndefined()
  })

  it('defaults new drafts to the first visible calendar and its category', () => {
    const d = emptyDraft('2026-11-30', demo)
    expect(d.calendarId).toBe('demo-cal-class')
    expect(d.categoryId).toBe('cat-class')
    expect([d.startTime, d.endTime, d.busy]).toEqual(['09:00', '10:00', true])
  })

  it('rejects an end time before the start time without changing the draft', () => {
    const d = draft({ startTime: '11:00', endTime: '10:00' })
    const copy = structuredClone(d)
    expect(validateEventDraft(d, demo, CHI)).toEqual({ endTime: 'End time must be after start time' })
    expect(d).toEqual(copy)
    expect(createEvent(d, ctx)(demo).ok).toBe(false)
  })

  it('reports missing title and calendar', () => {
    expect(validateEventDraft(draft({ title: '  ', calendarId: '' }), demo, CHI)).toMatchObject({ title: 'Enter a title', calendarId: 'Choose a calendar' })
  })

  it('accepts an overnight event that ends the next day', () => {
    const s = ok(createEvent(draft({ startTime: '21:00', endTime: '00:30', endsNextDay: true }), ctx)(demo))
    expect(s.fixedEvents.find((e) => e.id === 'new-1')?.span).toMatchObject({ start: '2026-12-01T03:00:00.000Z', end: '2026-12-01T06:30:00.000Z' })
  })

  it('validates repeat settings', () => {
    expect(validateEventDraft(draft({ repeat: { kind: 'weekly', interval: 1, weekdays: [], ends: { kind: 'never' } } }), demo, CHI)).toEqual({ 'repeat.weekdays': 'Choose at least one day' })
    expect(validateEventDraft(draft({ repeat: { kind: 'daily', interval: 0, weekdays: [], ends: { kind: 'never' } } }), demo, CHI)).toEqual({ 'repeat.interval': 'Enter a number from 1 to 365' })
    expect(validateEventDraft(draft({ repeat: { kind: 'daily', interval: 1, weekdays: [], ends: { kind: 'after', count: 0 } } }), demo, CHI)).toEqual({ 'repeat.count': 'Enter a number from 1 to 365' })
    expect(validateEventDraft(draft({ repeat: { kind: 'daily', interval: 1, weekdays: [], ends: { kind: 'on', date: '2026-11-29' } } }), demo, CHI)).toEqual({ 'repeat.date': 'End date must be after the first event' })
  })

  it('creates an all-day event with an exclusive end date', () => {
    const s = ok(createEvent(draft({ allDay: true, date: '2026-12-01', endDate: '2026-12-03' }), ctx)(demo))
    expect(s.fixedEvents.find((e) => e.id === 'new-1')?.span).toEqual({ allDay: true, startDate: '2026-12-01', endDateExclusive: '2026-12-04', timeZone: CHI })
  })

  it('round-trips an event through a draft', () => {
    const club = demo.fixedEvents.find((e) => e.id === 'demo-evt-club')
    if (!club) throw new Error('missing')
    const d = draftFromEvent(club, null, CHI)
    expect(d).toMatchObject({ title: 'Club Meeting', date: '2026-11-30', startTime: '18:00', endTime: '20:00', endsNextDay: false })
    expect(d.repeat).toEqual({ kind: 'weekly', interval: 1, weekdays: [1], ends: { kind: 'never' } })
  })
})

describe('AT-10 occurrence and series edits', () => {
  const demo = buildDemoSnapshot()
  const class12 = () => {
    const e = demo.fixedEvents.find((x) => x.id === 'demo-evt-class12')
    if (!e) throw new Error('missing')
    return e
  }
  const wedKey = '2026-12-02T14:00:00.000Z'

  it('edits only one occurrence', () => {
    const occ = occurrences(demo, 'demo-evt-class12').find((o) => o.key === wedKey) ?? null
    const d = { ...draftFromEvent(class12(), occ, CHI), title: 'Review session' }
    const s = ok(updateEvent('demo-evt-class12', d, 'occurrence', wedKey, ctx)(demo))
    expect(occurrences(s, 'demo-evt-class12').map((o) => o.event.title)).toEqual(['Class 1, 2', 'Review session', 'Class 1, 2'])
    expect(s.fixedEvents.find((e) => e.id === 'demo-evt-class12')?.title).toBe('Class 1, 2')
  })

  it('resets orphaned occurrence edits when the series time changes', () => {
    const occ = occurrences(demo, 'demo-evt-class12').find((o) => o.key === wedKey) ?? null
    const edited = ok(updateEvent('demo-evt-class12', { ...draftFromEvent(class12(), occ, CHI), title: 'Review session' }, 'occurrence', wedKey, ctx)(demo))
    const seriesDraft = { ...draftFromEvent(class12(), null, CHI), startTime: '09:00', endTime: '12:00' }
    expect(previewSeriesUpdate(edited, 'demo-evt-class12', seriesDraft, CHI).removedExceptions).toBe(1)
    const s = ok(updateEvent('demo-evt-class12', seriesDraft, 'series', null, ctx)(edited))
    expect(s.recurrenceExceptions.filter((x) => x.eventId === 'demo-evt-class12')).toHaveLength(0)
    const wed = occurrences(s, 'demo-evt-class12')[1]
    expect(wed?.start).toBe('2026-12-02T15:00:00.000Z')
    expect(wed?.event.title).toBe('Class 1, 2')
  })

  it('keeps occurrence edits when only the series title changes', () => {
    const occ = occurrences(demo, 'demo-evt-class12').find((o) => o.key === wedKey) ?? null
    const edited = ok(updateEvent('demo-evt-class12', { ...draftFromEvent(class12(), occ, CHI), title: 'Review session' }, 'occurrence', wedKey, ctx)(demo))
    const seriesDraft = { ...draftFromEvent(class12(), null, CHI), title: 'HCI lecture' }
    expect(previewSeriesUpdate(edited, 'demo-evt-class12', seriesDraft, CHI).removedExceptions).toBe(0)
    const s = ok(updateEvent('demo-evt-class12', seriesDraft, 'series', null, ctx)(edited))
    expect(occurrences(s, 'demo-evt-class12').map((o) => o.event.title)).toEqual(['HCI lecture', 'Review session', 'HCI lecture'])
  })

  it('deletes one occurrence or the whole series', () => {
    const one = ok(deleteEvent('demo-evt-class12', 'occurrence', wedKey)(demo))
    expect(occurrences(one, 'demo-evt-class12').map((o) => o.key)).not.toContain(wedKey)
    const all = ok(deleteEvent('demo-evt-class12', 'series', null)(one))
    expect(all.fixedEvents.some((e) => e.id === 'demo-evt-class12')).toBe(false)
    expect(all.recurrenceExceptions.some((x) => x.eventId === 'demo-evt-class12')).toBe(false)
  })

  it('fails clearly when the event does not exist', () => {
    expect(deleteEvent('ghost', 'series', null)(demo).ok).toBe(false)
  })
})

describe('overlap detection (SPEC §4.2)', () => {
  const demo = buildDemoSnapshot()

  it('finds busy events overlapping a new event', () => {
    expect(findOverlaps(demo, draft({ startTime: '10:00', endTime: '12:00' }), null, CHI).map((i) => i.title)).toEqual(['Class 1, 2'])
  })

  it('ignores events marked free and the event being edited', () => {
    const s = ok(createEvent(draft({ title: 'Free thing', startTime: '10:00', endTime: '12:00', busy: false }), ctx)(demo))
    const titles = findOverlaps(s, draft({ startTime: '10:30', endTime: '10:45' }), null, CHI).map((i) => i.title)
    expect(titles).toEqual(['Class 1, 2'])
    expect(findOverlaps(demo, draft({ startTime: '10:00', endTime: '12:00' }), 'demo-evt-class12', CHI)).toEqual([])
  })
})
