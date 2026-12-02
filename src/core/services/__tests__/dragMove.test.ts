import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { buildDayAgenda } from '../../agenda/agenda'
import type { AgendaItem } from '../../agenda/items'
import type { AppSnapshot } from '../../model/types'
import { canDrag, dropSlots, MAX_SLOTS_PER_GAP, planMove } from '../dragMove'

const MON = '2026-11-30'
const MON_6AM = clock(MON, '06:00')
const itemNamed = (s: AppSnapshot, title: string, date = MON): AgendaItem => {
  const found = buildDayAgenda(s, date).timed.find((i) => i.title === title)
  if (!found) throw new Error(`no ${title}`)
  return found
}
const apply = (s: AppSnapshot, r: ReturnType<typeof planMove>): AppSnapshot => {
  if (!r.ok) throw new Error(r.error)
  const next = r.value.command(s)
  if (!next.ok) throw new Error(JSON.stringify(next.error))
  return next.value
}

describe('drag and drop: moving a recurring event moves only that occurrence', () => {
  it('keeps the duration, writes one occurrence exception and leaves the series alone', () => {
    const s = buildDemoSnapshot()
    const item = itemNamed(s, 'Class 1, 2') // 08:00–11:00, weekly Mon/Wed/Fri
    const planned = planMove(s, item, at(MON, '13:00'), MON_6AM)
    expect(planned.ok && [planned.value.start, planned.value.end]).toEqual([at(MON, '13:00'), at(MON, '16:00')])
    const next = apply(s, planned)
    expect(next.fixedEvents).toEqual(s.fixedEvents)
    expect(next.recurrenceExceptions).toHaveLength(1)
    const moved = itemNamed(next, 'Class 1, 2')
    expect([moved.start, moved.end]).toEqual([at(MON, '13:00'), at(MON, '16:00')])
    // Wednesday's occurrence is unchanged.
    const wed = itemNamed(next, 'Class 1, 2', '2026-12-02')
    expect(wed.start).toBe(at('2026-12-02', '08:00'))
  })
  it('moves a one-off event itself, keeping its other properties', () => {
    const s = withItems(baseSnapshot(), { events: [makeEvent('e', { title: 'Dentist', start: at(MON, '09:00'), end: at(MON, '09:45'), location: 'Main St', priority: 'high' } as never)] })
    const next = apply(s, planMove(s, itemNamed(s, 'Dentist'), at(MON, '14:00'), MON_6AM))
    const e = next.fixedEvents[0]
    expect(e?.span).toMatchObject({ start: at(MON, '14:00'), end: at(MON, '14:45') })
    expect(e).toMatchObject({ title: 'Dentist', location: 'Main St', priority: 'high' })
  })
})

describe('drag and drop: refused moves say why', () => {
  const s = buildDemoSnapshot()
  it('refuses overlaps with other busy items, including hidden calendars', () => {
    const r = planMove(s, itemNamed(s, 'Class 1, 2'), at(MON, '17:00'), MON_6AM)
    expect(r.ok ? '' : r.error).toMatch(/overlap Club Meeting/)
    const hidden = { ...s, preferences: { ...s.preferences, visibleCalendarIds: [] } }
    const h = planMove(hidden, itemNamed(s, 'Class 1, 2'), at(MON, '17:00'), MON_6AM)
    expect(h.ok).toBe(false)
  })
  it('lets an item move into its own current time', () => {
    expect(planMove(s, itemNamed(s, 'Class 1, 2'), at(MON, '09:00'), MON_6AM).ok).toBe(true)
  })
  it('refuses the past and the same time', () => {
    const r = planMove(s, itemNamed(s, 'Club Meeting'), at(MON, '12:00'), clock(MON, '13:00'))
    expect(r.ok ? '' : r.error).toMatch(/past/)
    const same = planMove(s, itemNamed(s, 'Club Meeting'), at(MON, '18:00'), MON_6AM)
    expect(same.ok ? '' : same.error).toMatch(/already/)
  })
  it('refuses all-day and imported items', () => {
    const local = itemNamed(s, 'Job')
    const allDay = { ...local, allDay: true } as AgendaItem
    expect(canDrag(allDay)).toBe(false)
    expect(planMove(s, allDay, at(MON, '12:00'), MON_6AM).ok).toBe(false)
    expect(canDrag(local)).toBe(true)
    expect(canDrag({ ...local, source: 'ics' })).toBe(false)
  })
})

describe('drag and drop: task blocks keep every task rule', () => {
  const s = () =>
    withItems(baseSnapshot(), {
      tasks: [makeTask('t', { title: 'Essay', durationMinutes: 60, deadline: at(MON, '15:00'), earliestStart: at(MON, '09:00') })],
      blocks: [makeBlock('b', 't', at(MON, '10:00'), at(MON, '11:00'))],
    })
  it('moves the block with the same length through moveBlock', () => {
    const snap = s()
    const next = apply(snap, planMove(snap, itemNamed(snap, 'Essay'), at(MON, '13:00'), MON_6AM))
    expect(next.taskBlocks).toEqual([{ id: 'b', taskId: 't', start: at(MON, '13:00'), end: at(MON, '14:00') }])
  })
  it('refuses a time after the deadline or before the earliest start', () => {
    const snap = s()
    const late = planMove(snap, itemNamed(snap, 'Essay'), at(MON, '14:30'), MON_6AM)
    expect(late.ok ? '' : late.error).toMatch(/after the task’s deadline/)
    const early = planMove(snap, itemNamed(snap, 'Essay'), at(MON, '08:00'), MON_6AM)
    expect(early.ok ? '' : early.error).toMatch(/before the task’s earliest start/)
  })
})

describe('drag and drop: drop targets', () => {
  it('offers only times where the whole item fits, counting its own time as free, and caps the targets per row', () => {
    const s = buildDemoSnapshot()
    const item = itemNamed(s, 'Club Meeting') // 18:00–20:00, 2 hours
    const groups = dropSlots(s, MON, item, MON_6AM)
    const afternoon = groups.find((g) => g.gapStart === at(MON, '11:00'))
    expect(afternoon?.slots.length).toBeGreaterThan(0)
    expect(afternoon?.slots.length).toBeLessThanOrEqual(MAX_SLOTS_PER_GAP)
    for (const g of groups) for (const slot of g.slots) {
      expect(Date.parse(slot.end) - Date.parse(slot.start)).toBe(2 * 3_600_000)
      expect(planMove(s, item, slot.start, MON_6AM).ok).toBe(true)
    }
    // The 11:00–18:00 row can host 11:00 to 16:00 starts on its own and up to 18:00 with the meeting's own time.
    expect(afternoon?.slots[0]?.start).toBe(at(MON, '11:00'))
    // 9:30 PM–midnight (2.5 hours) is too short for the 3-hour class.
    const classGroups = dropSlots(s, MON, itemNamed(s, 'Class 1, 2'), MON_6AM)
    expect(classGroups.find((g) => g.gapStart === at(MON, '21:30'))?.slots).toEqual([])
  })
  it('never offers past times', () => {
    const s = buildDemoSnapshot()
    const groups = dropSlots(s, MON, itemNamed(s, 'Job'), clock(MON, '14:10'))
    for (const g of groups) for (const slot of g.slots) expect(Date.parse(slot.start)).toBeGreaterThanOrEqual(Date.parse(at(MON, '14:15')))
  })
})
