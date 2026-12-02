import { createEmptySnapshot } from '../../model/defaults'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { createCalendar, deleteCalendar, setAllCalendarsVisible, setCalendarVisible } from '../calendars'
import { deleteEvent } from '../events'
import {
  applyDisplayChanges,
  displayPreferenceChanges,
  mergeDisplayChanges,
  setCalendarsExpanded,
  setDensity,
  setSchedulingWindows,
  setViewOptionsExpanded,
  setWeekStartsOn,
  validateWindows,
} from '../preferences'

describe('preference commands', () => {
  it('sets the density without mutating the input snapshot', () => {
    const before = createEmptySnapshot('UTC')
    const result = setDensity('detailed')(before)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.preferences.density).toBe('detailed')
    expect(before.preferences.density).toBe('minimal')
  })

  it('keeps the revision unchanged (the repository assigns revisions)', () => {
    const before = createEmptySnapshot('UTC')
    const result = setWeekStartsOn(1)(before)
    expect(result.ok && result.value.revision).toBe(0)
    expect(result.ok && result.value.preferences.weekStartsOn).toBe(1)
  })
})

describe('AT-11 scheduling windows', () => {
  it('accepts midnight and validates days, chronological times and optional date bounds', () => {
    expect(validateWindows([{ daysOfWeek: [0], startTime: '07:00', endTime: '24:00' }])).toEqual({})
    expect(validateWindows([{ daysOfWeek: [], startTime: '10:00', endTime: '09:00', startDate: '2026-12-02', endDate: '2026-12-01' }])).toMatchObject({
      '0.daysOfWeek': 'Choose at least one day',
      '0.endTime': 'End time must be after start time',
      '0.endDate': 'End date must be on or after start date',
    })
    expect(validateWindows([{ daysOfWeek: [1], startTime: '07:00', endTime: '24:00', startDate: '2026-02-30' }])).toHaveProperty('0.startDate')
  })

  it('rejects saving no scheduling windows', () => {
    expect(setSchedulingWindows([])(createEmptySnapshot('UTC')).ok).toBe(false)
  })
})

describe('FR-019 view options preference', () => {
  it('is expanded by default and can be collapsed without mutating the input', () => {
    const before = createEmptySnapshot('UTC')
    expect(before.preferences.viewOptionsExpanded).toBe(true)
    const result = setViewOptionsExpanded(false)(before)
    expect(result.ok && result.value.preferences.viewOptionsExpanded).toBe(false)
    expect(before.preferences.viewOptionsExpanded).toBe(true)
    expect(result.ok && result.value.revision).toBe(0)
  })
})

describe('display-only preference changes (undo history)', () => {
  const base = buildDemoSnapshot()
  const run = (command: ReturnType<typeof setDensity>, from = base) => {
    const result = command(from)
    if (!result.ok) throw new Error('command failed')
    return result.value
  }

  it('reports exactly the display preferences that changed', () => {
    expect(displayPreferenceChanges(base, run(setDensity('detailed')))).toEqual({ density: 'detailed' })
    expect(displayPreferenceChanges(base, run(setViewOptionsExpanded(false)))).toEqual({ viewOptionsExpanded: false })
    const both = run(setViewOptionsExpanded(false), run(setDensity('balanced')))
    expect(displayPreferenceChanges(base, both)).toEqual({ density: 'balanced', viewOptionsExpanded: false })
  })

  it('reports an empty change when nothing differs', () => {
    expect(displayPreferenceChanges(base, base)).toEqual({})
  })

  it('returns null when anything other than display preferences changed', () => {
    expect(displayPreferenceChanges(base, run(setWeekStartsOn(1)))).toBeNull()
    const result = deleteEvent('demo-evt-club', 'series', null)(base)
    if (!result.ok) throw new Error('delete failed')
    expect(displayPreferenceChanges(base, result.value)).toBeNull()
    const mixed = run(setDensity('detailed'), result.value)
    expect(displayPreferenceChanges(base, mixed)).toBeNull()
  })

  it('applies display changes on top of another snapshot and leaves the rest alone', () => {
    const result = deleteEvent('demo-evt-club', 'series', null)(base)
    if (!result.ok) throw new Error('delete failed')
    const deleted = result.value
    const restored = applyDisplayChanges(deleted, { density: 'detailed', viewOptionsExpanded: false })
    expect(restored.preferences.density).toBe('detailed')
    expect(restored.preferences.viewOptionsExpanded).toBe(false)
    expect(restored.fixedEvents).toBe(deleted.fixedEvents)
    expect(deleted.preferences.density).toBe('minimal')
    expect(applyDisplayChanges(deleted, {})).toBe(deleted)
  })
})

describe('FR-004 / FR-019 calendar section and visibility are display-only', () => {
  const base = buildDemoSnapshot()
  const apply = (cmd: ReturnType<typeof setDensity>, from = base) => {
    const result = cmd(from)
    if (!result.ok) throw new Error('command failed')
    return result.value
  }

  it('collapses the My calendars section without mutating the input', () => {
    expect(base.preferences.calendarsExpanded).toBe(true)
    const next = apply(setCalendarsExpanded(false))
    expect(next.preferences.calendarsExpanded).toBe(false)
    expect(base.preferences.calendarsExpanded).toBe(true)
    expect(displayPreferenceChanges(base, next)).toEqual({ calendarsExpanded: false })
  })

  it('reports per-calendar visibility changes, individual and bulk', () => {
    expect(displayPreferenceChanges(base, apply(setCalendarVisible('demo-cal-work', false)))).toEqual({ calendarVisibility: { 'demo-cal-work': false } })
    const none = displayPreferenceChanges(base, apply(setAllCalendarsVisible(false)))
    expect(Object.keys(none?.calendarVisibility ?? {}).sort()).toEqual(base.calendars.map((c) => c.id).sort())
    expect(Object.values(none?.calendarVisibility ?? {}).every((v) => !v)).toBe(true)
    const partial = apply(setCalendarVisible('demo-cal-work', false))
    expect(displayPreferenceChanges(partial, apply(setAllCalendarsVisible(true), partial))).toEqual({ calendarVisibility: { 'demo-cal-work': true } })
  })

  it('ignores visibility order and combines with density and the panel state', () => {
    const next = apply(setCalendarVisible('demo-cal-work', false), apply(setViewOptionsExpanded(false), apply(setDensity('detailed'))))
    expect(displayPreferenceChanges(base, next)).toEqual({ density: 'detailed', viewOptionsExpanded: false, calendarVisibility: { 'demo-cal-work': false } })
  })

  it('returns null when calendars are created or deleted, even though visibility changes with them', () => {
    expect(displayPreferenceChanges(base, apply(createCalendar('Lab', 'cat-class', 'cal-lab')))).toBeNull()
    expect(displayPreferenceChanges(base, apply(deleteCalendar('demo-cal-class', { kind: 'delete-items' })))).toBeNull()
  })

  it('merges visibility overrides key by key and later values win', () => {
    const merged = mergeDisplayChanges(
      { density: 'balanced', calendarVisibility: { a: false, b: false } },
      { calendarVisibility: { b: true, c: false }, calendarsExpanded: false },
    )
    expect(merged).toEqual({ density: 'balanced', calendarsExpanded: false, calendarVisibility: { a: false, b: true, c: false } })
    expect(mergeDisplayChanges({}, {})).toEqual({})
  })

  it('applies visibility overrides only to calendars that exist, keeping the rest as the snapshot had them', () => {
    const withoutWork = apply(deleteCalendar('demo-cal-work', { kind: 'delete-items' }))
    // Work is absent here, so an override for it is ignored; Class is hidden; Homework keeps its own state.
    const restored = applyDisplayChanges(withoutWork, { calendarVisibility: { 'demo-cal-work': false, 'demo-cal-class': false } })
    expect(restored.preferences.visibleCalendarIds).not.toContain('demo-cal-class')
    expect(restored.preferences.visibleCalendarIds).not.toContain('demo-cal-work')
    expect(restored.preferences.visibleCalendarIds).toContain('demo-cal-homework')
    // A calendar the overrides never mention keeps the snapshot's visibility.
    const target = apply(setAllCalendarsVisible(true))
    expect(applyDisplayChanges(target, { calendarVisibility: { 'demo-cal-class': false } }).preferences.visibleCalendarIds).toContain('demo-cal-work')
    expect(applyDisplayChanges(target, { calendarVisibility: { 'nope': false } })).toBe(target)
  })
})

describe('FR-022 merged appearance preferences stay display-only (ADR-079)', () => {
  it('high contrast, color scheme and reduce motion are display-only; Undo keeps them', async () => {
    const { setColorScheme, setHighContrast, setReduceMotion, displayPreferenceChanges, applyDisplayChanges } = await import('../preferences')
    const start = buildDemoSnapshot()
    let next = start
    for (const command of [setHighContrast(true), setColorScheme('dark'), setReduceMotion(true)]) {
      const r = command(next)
      if (!r.ok) throw new Error('command failed')
      next = r.value
    }
    const changes = displayPreferenceChanges(start, next)
    expect(changes).toEqual({ highContrast: true, colorScheme: 'dark', reduceMotion: true })
    expect(applyDisplayChanges(start, changes ?? {}).preferences).toMatchObject({ highContrast: true, colorScheme: 'dark', reduceMotion: true })
  })
  it('palette changes rewrite categories, so they stay undoable, and never make a scheduling plan stale', async () => {
    const { applyPalette } = await import('../palette')
    const { displayPreferenceChanges } = await import('../preferences')
    const { schedulingFingerprint } = await import('../../scheduling/fingerprint')
    const start = buildDemoSnapshot()
    const r = applyPalette('colorblind')(start)
    if (!r.ok) throw new Error('palette failed')
    expect(displayPreferenceChanges(start, r.value)).toBeNull()
    expect(schedulingFingerprint(r.value)).toBe(schedulingFingerprint(start))
  })
})
