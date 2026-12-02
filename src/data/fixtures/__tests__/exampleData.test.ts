import { itemsInRange } from '../../../core/agenda/agenda'
import { parseSnapshot } from '../../../core/model/schemas'
import { expandEvent } from '../../../core/recurrence/expand'
import { addDaysToLocalDate, instantFromLocal, startOfWeek } from '../../../core/time/dates'
import { buildExampleSnapshot } from '../exampleData'

const CHI = 'America/Chicago'
const TODAY = '2026-12-02'
const W = startOfWeek(TODAY, 1)
const day = (n: number) => addDaysToLocalDate(W, n)

describe('AT-34 example data (events)', () => {
  const s = buildExampleSnapshot(TODAY, CHI)

  it('is valid for an ordinary week and a DST week', () => {
    expect(parseSnapshot(s).ok).toBe(true)
    expect(parseSnapshot(buildExampleSnapshot('2027-03-10', CHI)).ok).toBe(true)
  })

  it('is deterministic for the same date and zone', () => {
    expect(buildExampleSnapshot(TODAY, CHI)).toEqual(s)
  })

  it('has seven calendars including Holidays', () => {
    expect(s.calendars.map((c) => c.name)).toEqual(['Class', 'Homework', 'Meetings', 'Personal', 'Exercise', 'Work', 'Holidays'])
    expect(s.preferences.visibleCalendarIds).toHaveLength(7)
  })

  it('anchors to the current week so today has events', () => {
    expect(itemsInRange(s, TODAY, addDaysToLocalDate(TODAY, 1), { visibleOnly: true }).get(TODAY)?.length).toBeGreaterThan(0)
  })

  it('has a crowded day for the overflow button', () => {
    expect(itemsInRange(s, day(8), day(9), { visibleOnly: true }).get(day(8))?.length).toBeGreaterThanOrEqual(6)
  })

  it('has one cancelled and one moved occurrence', () => {
    const range = { start: instantFromLocal(W, '00:00', CHI), end: instantFromLocal(day(7), '00:00', CHI) }
    const hci = s.fixedEvents.find((e) => e.id === 'ex-evt-hci')
    const standup = s.fixedEvents.find((e) => e.id === 'ex-evt-standup')
    if (!hci || !standup) throw new Error('missing')
    expect(expandEvent(hci, s.recurrenceExceptions, range).occurrences.map((o) => o.startDate)).toEqual([W, day(4)])
    const moved = expandEvent(standup, s.recurrenceExceptions, range).occurrences.find((o) => o.isException)
    expect(moved?.start).toBe(instantFromLocal(day(3), '09:30', CHI))
  })

  it('shows the concert on both sides of midnight', () => {
    const map = itemsInRange(s, day(5), day(7), { visibleOnly: true })
    expect(map.get(day(5))?.map((i) => i.title)).toContain('Concert')
    expect(map.get(day(6))?.map((i) => i.title)).toContain('Concert')
  })

  it('covers every priority, free time, all-day and multi-day events', () => {
    expect(new Set(s.fixedEvents.map((e) => e.priority))).toEqual(new Set(['high', 'medium', 'low', 'unlisted']))
    expect(s.fixedEvents.some((e) => !e.busy)).toBe(true)
    const allDay = s.fixedEvents.filter((e) => e.span.allDay)
    expect(allDay.some((e) => e.span.allDay && e.span.endDateExclusive > addDaysToLocalDate(e.span.startDate, 1))).toBe(true)
  })

  it('covers every recurrence kind', () => {
    const r = s.fixedEvents.flatMap((e) => (e.recurrence ? [e.recurrence] : []))
    expect(r.some((x) => x.weekdays?.length === 5)).toBe(true)
    expect(r.some((x) => x.interval === 2)).toBe(true)
    expect(r.some((x) => x.count !== undefined)).toBe(true)
    expect(r.some((x) => x.untilDate !== undefined)).toBe(true)
    expect(r.some((x) => x.count === undefined && x.untilDate === undefined)).toBe(true)
  })
})

describe('AT-34 example tasks', () => {
  it('includes six tasks, with completed, split, scheduled, preferred-window and overdue examples', () => {
    const snapshot = buildExampleSnapshot(TODAY, CHI)
    expect(snapshot.flexibleTasks).toHaveLength(6)
    const byTitle = (title: string) => snapshot.flexibleTasks.find((task) => task.title === title)
    expect(byTitle('Pay rent')?.completedAt).toBeDefined()
    expect(byTitle('Write lab report')?.allowSplit).toBe(true)
    expect(byTitle('Prepare presentation')?.preferredWindows?.[0]?.daysOfWeek).toEqual([1, 2, 3, 4, 5])
    expect(byTitle('Renew library book')?.deadline).toBe(instantFromLocal(day(-1), '12:00', CHI))
    expect(snapshot.taskBlocks.map((block) => block.taskId)).toEqual([byTitle('Write lab report')?.id, byTitle('Grocery run')?.id])
  })
})

describe('AT-15 example data is rich enough to compare density levels', () => {
  const snapshot = buildExampleSnapshot(TODAY, CHI)
  const items = [...snapshot.fixedEvents, ...snapshot.flexibleTasks]

  it('gives every item but the holiday a location or description, tags and a description', () => {
    for (const item of items.filter((i) => i.title !== 'Campus holiday')) {
      expect(item.tags.length, `${item.title} tags`).toBeGreaterThan(0)
      expect(item.description, `${item.title} description`).toBeTruthy()
    }
  })

  it('gives every item but the holiday and one task a named priority', () => {
    const unlisted = items.filter((i) => i.priority === 'unlisted').map((i) => i.title)
    expect(unlisted).toEqual(['Campus holiday'])
  })

  it('has a long description that the Detailed card clamps to two lines', () => {
    expect(items.some((i) => (i.description?.length ?? 0) > 100)).toBe(true)
  })
})
