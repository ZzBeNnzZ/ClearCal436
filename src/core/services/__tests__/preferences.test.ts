import { createEmptySnapshot } from '../../model/defaults'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { deleteEvent } from '../events'
import {
  applyDisplayChanges,
  displayPreferenceChanges,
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
