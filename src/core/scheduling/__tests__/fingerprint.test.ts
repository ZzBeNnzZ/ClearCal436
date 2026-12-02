import { baseSnapshot, at, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import type { AppSnapshot } from '../../model/types'
import { setCalendarVisible } from '../../services/calendars'
import { setDensity, setViewOptionsExpanded } from '../../services/preferences'
import { schedulingFingerprint } from '../fingerprint'

function seeded(): AppSnapshot {
  return withItems(baseSnapshot(), {
    tasks: [makeTask('t1', { priority: 'high', durationMinutes: 120 }), makeTask('t2', { allowSplit: true })],
    blocks: [makeBlock('b1', 't1', at('2026-12-02', '09:00'), at('2026-12-02', '10:00'))],
    events: [makeEvent('e1'), makeEvent('e2', { recurrence: { frequency: 'weekly', interval: 1, weekdays: [1, 3] } })],
    exceptions: [{ eventId: 'e2', originalOccurrenceKey: at('2026-12-02', '10:00'), cancelled: true }],
  })
}
const fp = schedulingFingerprint
const apply = (s: AppSnapshot, cmd: (s: AppSnapshot) => { ok: boolean; value?: AppSnapshot }) => {
  const r = cmd(s)
  if (!r.ok || !r.value) throw new Error('command failed')
  return r.value
}

describe('AT-14 scheduling fingerprint: stability', () => {
  it('is deterministic and ignores collection order, key order and the revision', () => {
    const s = seeded()
    expect(fp(s)).toBe(fp(structuredClone(s)))
    const shuffled: AppSnapshot = {
      ...s,
      flexibleTasks: [...s.flexibleTasks].reverse(),
      fixedEvents: [...s.fixedEvents].reverse(),
      taskBlocks: [...s.taskBlocks].reverse(),
      revision: 99,
    }
    expect(fp(shuffled)).toBe(fp(s))
    const task = s.flexibleTasks[0]
    if (!task) throw new Error('missing task')
    const reordered = { ...s, flexibleTasks: [Object.fromEntries(Object.entries(task).reverse()) as typeof task, ...s.flexibleTasks.slice(1)] }
    expect(fp(reordered)).toBe(fp(s))
  })

  it('treats the order of scheduling windows and of weekdays as irrelevant', () => {
    const s = seeded()
    const windows = [
      { daysOfWeek: [1, 2, 3], startTime: '08:00', endTime: '10:00' },
      { daysOfWeek: [4], startTime: '12:00', endTime: '14:00' },
    ]
    const a = { ...s, preferences: { ...s.preferences, schedulingWindows: windows } }
    const b = { ...s, preferences: { ...s.preferences, schedulingWindows: [windows[1], { ...windows[0], daysOfWeek: [3, 1, 2] }] as typeof windows } }
    expect(fp(b)).toBe(fp(a))
  })
})

describe('AT-14 display-only and cosmetic changes never make a plan stale', () => {
  it('ignores density, panel state, calendar visibility and section state', () => {
    const s = seeded()
    expect(fp(apply(s, setDensity('detailed')))).toBe(fp(s))
    expect(fp(apply(s, setViewOptionsExpanded(false)))).toBe(fp(s))
    expect(fp(apply(s, setCalendarVisible('cal-a', false)))).toBe(fp(s))
    expect(fp({ ...s, preferences: { ...s.preferences, calendarsExpanded: false, highContrast: true, paletteId: 'x', weekStartsOn: 1 } })).toBe(fp(s))
  })

  it('ignores titles, descriptions, tags, locations, categories, calendar names and event priority', () => {
    const s = seeded()
    const edited: AppSnapshot = {
      ...s,
      calendars: s.calendars.map((c) => ({ ...c, name: 'Renamed', categoryId: 'cat-class' })),
      categories: s.categories.map((c) => ({ ...c, color: '#000000', name: `${c.name}!` })),
      flexibleTasks: s.flexibleTasks.map((t) => ({ ...t, title: `${t.title} v2`, description: 'x', tags: ['a'], location: 'y', categoryId: 'cat-class', calendarId: 'cal-a', updatedAt: at('2026-12-02', '12:00') })),
      fixedEvents: s.fixedEvents.map((e) => ({ ...e, title: `${e.title} v2`, description: 'x', priority: 'high' as const, categoryId: 'cat-class', updatedAt: at('2026-12-02', '12:00') })),
    }
    expect(fp(edited)).toBe(fp(s))
  })
})

describe('AT-14 scheduling-relevant changes make a plan stale', () => {
  const changed = (mutate: (s: AppSnapshot) => AppSnapshot) => {
    const s = seeded()
    return fp(mutate(s)) !== fp(s)
  }
  const task = (s: AppSnapshot, patch: Partial<AppSnapshot['flexibleTasks'][number]>) => ({ ...s, flexibleTasks: s.flexibleTasks.map((t) => (t.id === 't1' ? { ...t, ...patch } : t)) })

  it('detects task priority, duration, deadline, earliest start, windows, splitting, session bounds and completion', () => {
    expect(changed((s) => task(s, { priority: 'low' }))).toBe(true)
    expect(changed((s) => task(s, { durationMinutes: 121 }))).toBe(true)
    expect(changed((s) => task(s, { deadline: at('2026-12-04', '18:00') }))).toBe(true)
    expect(changed((s) => task(s, { earliestStart: at('2026-12-02', '00:00') }))).toBe(true)
    expect(changed((s) => task(s, { preferredWindows: [{ daysOfWeek: [1], startTime: '09:00', endTime: '10:00' }] }))).toBe(true)
    expect(changed((s) => task(s, { allowSplit: true }))).toBe(true)
    expect(changed((s) => task(s, { minSessionMinutes: 45 }))).toBe(true)
    expect(changed((s) => task(s, { maxSessionMinutes: 120 }))).toBe(true)
    expect(changed((s) => task(s, { completedAt: at('2026-12-02', '12:00') }))).toBe(true)
  })

  it('detects block, event, exception, window and time zone changes', () => {
    expect(changed((s) => ({ ...s, taskBlocks: s.taskBlocks.map((b) => ({ ...b, end: at('2026-12-02', '10:15') })) }))).toBe(true)
    expect(changed((s) => ({ ...s, taskBlocks: [] }))).toBe(true)
    expect(changed((s) => ({ ...s, fixedEvents: s.fixedEvents.map((e) => (e.id === 'e1' ? { ...e, busy: false } : e)) }))).toBe(true)
    expect(changed((s) => ({ ...s, fixedEvents: s.fixedEvents.filter((e) => e.id !== 'e1') }))).toBe(true)
    expect(changed((s) => ({ ...s, fixedEvents: s.fixedEvents.map((e) => (e.id === 'e1' ? { ...e, span: { ...e.span, timeZone: 'UTC' } } : e)) }))).toBe(true)
    expect(changed((s) => ({ ...s, fixedEvents: s.fixedEvents.map((e) => (e.id === 'e2' ? { ...e, recurrence: { frequency: 'weekly' as const, interval: 2, weekdays: [1, 3] } } : e)) }))).toBe(true)
    expect(changed((s) => ({ ...s, recurrenceExceptions: [] }))).toBe(true)
    expect(changed((s) => ({ ...s, recurrenceExceptions: s.recurrenceExceptions.map((x) => ({ ...x, cancelled: false, override: { span: { allDay: false as const, start: at('2026-12-02', '11:00'), end: at('2026-12-02', '12:00'), timeZone: 'America/Chicago' } } })) }))).toBe(true)
    expect(changed((s) => ({ ...s, preferences: { ...s.preferences, schedulingWindows: [{ daysOfWeek: [1], startTime: '09:00', endTime: '17:00' }] } }))).toBe(true)
    expect(changed((s) => ({ ...s, preferences: { ...s.preferences, timeZone: 'America/New_York' } }))).toBe(true)
  })

  it('has a readable, versioned format', () => {
    expect(fp(seeded())).toMatch(/^sf1:e2:t2:b1:x1:[0-9a-f]{14}$/)
  })
})
