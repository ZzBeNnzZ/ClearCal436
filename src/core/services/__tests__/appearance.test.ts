import { at, baseSnapshot, makeEvent, makeTask, withItems } from '../../../test/builders'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { DARK_COLORS, effectiveColor } from '../../appearance/palettes'
import { parseSnapshot } from '../../model/schemas'
import type { AppSnapshot } from '../../model/types'
import { schedulingFingerprint } from '../../scheduling/fingerprint'
import { resetCustomColor, resetCustomPalette, saveCustomPalette, setAppearance, setCustomBase, setCustomColor, setHighContrast } from '../appearance'
import type { SnapshotCommand } from '../command'
import { applyDisplayChanges, displayPreferenceChanges } from '../preferences'
import { deleteEvent } from '../events'

const apply = (s: AppSnapshot, ...commands: SnapshotCommand[]): AppSnapshot => {
  let current = s
  for (const c of commands) {
    const r = c(current)
    if (!r.ok) throw new Error(JSON.stringify(r.error))
    current = r.value
  }
  return current
}
const demo = () => buildDemoSnapshot()

describe('FR-017 FR-018 appearance preferences', () => {
  it('sets the appearance and high contrast independently of each other', () => {
    const s = apply(demo(), setAppearance('dark'), setHighContrast(true))
    expect(s.preferences).toMatchObject({ appearance: 'dark', highContrast: true })
    const t = apply(s, setAppearance('colorblind'))
    expect(t.preferences).toMatchObject({ appearance: 'colorblind', highContrast: true })
    expect(apply(t, setHighContrast(false)).preferences).toMatchObject({ appearance: 'colorblind', highContrast: false })
  })
})

describe('FR-017 custom palette', () => {
  const custom = () => apply(demo(), setAppearance('custom'))

  it('stores HEX and rgb() colors as #RRGGBB', () => {
    const s = apply(custom(), setCustomColor('cat-class', '#a00'), setCustomColor('cat-homework', 'rgb(0, 100, 50)'))
    expect(s.preferences.customPalette).toEqual({ base: 'light', colors: { 'cat-class': '#AA0000', 'cat-homework': '#006432' } })
  })

  it('rejects invalid input, low contrast and unknown categories, leaving the snapshot untouched', () => {
    const s = custom()
    for (const bad of ['red', '#12', 'rgb(256, 0, 0)', '#FFFFAA']) {
      const r = setCustomColor('cat-class', bad)(s)
      expect(r.ok, bad).toBe(false)
      if (!r.ok) expect(r.error[0]?.path).toBe('color.cat-class')
    }
    expect(setCustomColor('nope', '#AA0000')(s).ok).toBe(false)
    expect(s.preferences.customPalette).toBeUndefined()
  })

  it('resets one color, then the whole palette, and keeps the chosen base', () => {
    const s = apply(custom(), setCustomBase('dark'), setCustomColor('cat-class', '#FFAA00'), setCustomColor('cat-work', '#33DDFF'))
    const one = apply(s, resetCustomColor('cat-class'))
    expect(one.preferences.customPalette).toEqual({ base: 'dark', colors: { 'cat-work': '#33DDFF' } })
    const all = apply(one, resetCustomPalette())
    expect(all.preferences.customPalette).toEqual({ base: 'dark', colors: {} })
  })

  it('keeps custom colors when switching between appearances and back', () => {
    const s = apply(custom(), setCustomColor('cat-class', '#AA0000'))
    const away = apply(s, setAppearance('dark'), setAppearance('colorblind'), setAppearance('light'))
    expect(away.preferences.customPalette).toEqual(s.preferences.customPalette)
    expect(effectiveColor(apply(away, setAppearance('custom')).preferences, s.categories[0] as never)).toBe('#AA0000')
  })

  it('keeps stored colors when the base changes, using them only where they stay readable', () => {
    const s = apply(custom(), setCustomColor('cat-class', '#101820'), setCustomBase('dark'))
    expect(s.preferences.customPalette?.colors['cat-class']).toBe('#101820')
    expect(effectiveColor(s.preferences, s.categories[0] as never)).toBe(DARK_COLORS['cat-class'])
  })

  it('does not change stored categories', () => {
    const before = demo()
    const after = apply(before, setAppearance('custom'), setCustomColor('cat-class', '#AA0000'))
    expect(after.categories).toEqual(before.categories)
  })
})

describe('FR-019 AT-20 saved data and display-only behavior', () => {
  it('older saved preferences without the new fields stay valid, and new ones validate', () => {
    expect(parseSnapshot(demo()).ok).toBe(true)
    expect(parseSnapshot(apply(demo(), setAppearance('custom'), setCustomColor('cat-class', '#AA0000'), setHighContrast(true))).ok).toBe(true)
    const bad = apply(demo(), setAppearance('custom'))
    const broken = { ...bad, preferences: { ...bad.preferences, customPalette: { base: 'light', colors: { 'cat-class': 'red' } } } }
    expect(parseSnapshot(broken).ok).toBe(false)
    expect(parseSnapshot({ ...bad, preferences: { ...bad.preferences, appearance: 'neon' } }).ok).toBe(false)
  })

  it('every appearance command is a display-only change', () => {
    const start = demo()
    for (const command of [setAppearance('dark'), setHighContrast(true), setCustomBase('dark'), setCustomColor('cat-class', '#AA0000'), resetCustomPalette()]) {
      const next = apply(start, command)
      expect(displayPreferenceChanges(start, next), String(command)).not.toBeNull()
    }
    expect(displayPreferenceChanges(apply(start, setAppearance('dark')), apply(start, setAppearance('dark')))).toEqual({})
    expect(displayPreferenceChanges(start, apply(start, setAppearance('dark'), deleteEvent('demo-evt-club', 'series', null)))).toBeNull()
  })

  it('never changes the scheduling fingerprint, so plans do not go stale', () => {
    const s = withItems(baseSnapshot(), { tasks: [makeTask('a', { durationMinutes: 60, deadline: at('2026-12-03', '17:00') })], events: [makeEvent('e')] })
    const before = schedulingFingerprint(s)
    const after = apply(s, setAppearance('custom'), setCustomBase('dark'), setCustomColor('cat-class', '#FFAA00'), setHighContrast(true), setAppearance('colorblind'), resetCustomPalette())
    expect(schedulingFingerprint(after)).toBe(before)
  })

  it('Undo restores data but keeps the appearance chosen since', () => {
    const start = demo()
    const target = start
    const kept = displayPreferenceChanges(start, apply(start, setAppearance('dark'), setHighContrast(true), setCustomColor('cat-class', '#AA0000')))
    expect(kept).not.toBeNull()
    const restored = applyDisplayChanges(target, kept ?? {})
    expect(restored.preferences).toMatchObject({ appearance: 'dark', highContrast: true, customPalette: { base: 'light', colors: { 'cat-class': '#AA0000' } } })
    expect(restored.fixedEvents).toEqual(target.fixedEvents)
  })
})

describe('FR-017 saving a drafted palette', () => {
  it('saves base and colors at once, normalized, dropping unknown categories', () => {
    const s = apply(demo(), saveCustomPalette({ base: 'dark', colors: { 'cat-class': '#fa0', ghost: '#FFFFFF' } }))
    expect(s.preferences.customPalette).toEqual({ base: 'dark', colors: { 'cat-class': '#FFAA00' } })
  })
  it('rejects the whole save if any color is invalid on the base', () => {
    const r = saveCustomPalette({ base: 'light', colors: { 'cat-class': '#AA0000', 'cat-work': '#FFFF99' } })(demo())
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.map((e) => e.path)).toEqual(['color.cat-work'])
  })
  it('is display-only and leaves the scheduling fingerprint alone', () => {
    const s = demo()
    const next = apply(s, saveCustomPalette({ base: 'dark', colors: { 'cat-class': '#FFAA00' } }))
    expect(displayPreferenceChanges(s, next)).toMatchObject({ customPalette: { base: 'dark' } })
    expect(schedulingFingerprint(next)).toBe(schedulingFingerprint(s))
  })
})
