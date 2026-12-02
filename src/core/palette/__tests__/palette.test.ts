import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { parseSnapshot } from '../../model/schemas'
import type { AppSnapshot } from '../../model/types'
import { addCategory, applyPalette, setCategoryColors } from '../../services/palette'
import { contrastRatio } from '../contrast'
import { PALETTE_TOKENS, LIGHT_TOKENS } from '../../../shared/styles/tokens'
import { accentProblems, deriveAccentTokens, parseAccent } from '../accent'
import { PALETTES } from '../presets'
import { colorProblems, parseUserColor, safeTextOn } from '../validateColor'

function ok(s: AppSnapshot, cmd: (x: AppSnapshot) => { ok: boolean; value?: AppSnapshot }): AppSnapshot {
  const r = cmd(s)
  if (!r.ok || !r.value) throw new Error('command failed')
  return r.value
}
const colorOf = (s: AppSnapshot, id: string) => s.categories.find((c) => c.id === id)?.color

describe('AT-28 contrast audit of every preset', () => {
  for (const palette of PALETTES) {
    it(`${palette.name}: every color is readable with white text and visible on cards and the page`, () => {
      for (const [id, hex] of Object.entries(palette.colors)) {
        expect(colorProblems(hex).ok, `${palette.id}/${id}`).toBe(true)
        expect(contrastRatio(hex, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(hex, (palette.id === 'default' ? LIGHT_TOKENS : PALETTE_TOKENS[palette.id]).surfacePage)).toBeGreaterThanOrEqual(4.5)
      }
    })
  }

  it('names every category color of every preset in words', () => {
    for (const p of PALETTES) for (const id of Object.keys(p.colors)) expect(p.colorNames[id as keyof typeof p.colorNames], `${p.id}/${id}`).toMatch(/\w/)
  })

  it('describes no preset as clinically beneficial', () => {
    for (const p of PALETTES) expect(p.description).not.toMatch(/clinic|therap|treat|cure/i)
  })
})

describe('AT-18 palette core', () => {
  it('applies a preset to the default categories only', () => {
    let s = buildDemoSnapshot()
    s = ok(s, addCategory('Volunteering', 'Users', '#7A2E00', 'cat-volunteer'))
    const next = ok(s, applyPalette('colorblind'))
    expect(colorOf(next, 'cat-homework')).toBe('#A14A00')
    expect(colorOf(next, 'cat-volunteer')).toBe('#7A2E00')
    expect(next.preferences.paletteId).toBe('colorblind')
  })

  it('parses HEX and RGB input', () => {
    expect(parseUserColor({ r: 8, g: 127, b: 91 })).toBe('#087F5B')
    expect(parseUserColor('#fff')).toBe('#FFFFFF')
    expect(parseUserColor(' #0b6e4f ')).toBe('#0B6E4F')
    expect(parseUserColor('#12345')).toBeNull()
    expect(parseUserColor({ r: 256, g: 0, b: 0 })).toBeNull()
    expect(parseUserColor({ r: 1.5, g: 0, b: 0 })).toBeNull()
  })

  it('explains a color that is too light, with the measured ratio', () => {
    const result = colorProblems('#F5D90A')
    expect(result.ok).toBe(false)
    expect(result.message).toBe('This color is too light to read. Choose a darker shade.')
    expect(result.detail).toMatch(/^Contrast 1\.\d:1, needs 4\.5:1$/)
    expect(colorProblems('#087F5B')).toMatchObject({ ok: true, message: null })
    expect(safeTextOn('#087F5B')).toBe('#FFFFFF')
    expect(safeTextOn('#F5D90A')).toBe('#000000')
  })

  it('saves valid custom colors and marks the palette custom; rejects unreadable ones without changes', () => {
    const s = buildDemoSnapshot()
    const next = ok(s, setCategoryColors({ 'cat-homework': '#0b6e4f' }))
    expect(colorOf(next, 'cat-homework')).toBe('#0B6E4F')
    expect(next.preferences.paletteId).toBe('custom')
    const bad = setCategoryColors({ 'cat-homework': '#F5D90A' })(s)
    expect(bad).toMatchObject({ ok: false, error: [{ path: 'cat-homework', message: 'This color is too light to read. Choose a darker shade.' }] })
    expect(setCategoryColors({ missing: '#087F5B' })(s).ok).toBe(false)
    expect(ok(s, setCategoryColors({ 'cat-homework': '#087F5B' }, 'default')).preferences.paletteId).toBe('default')
  })

  it('adds a category with a unique name and a readable color', () => {
    const s = buildDemoSnapshot()
    const next = ok(s, addCategory('  Volunteering ', 'Users', '#7a2e00', 'cat-v'))
    expect(next.categories.at(-1)).toEqual({ id: 'cat-v', name: 'Volunteering', icon: 'Users', color: '#7A2E00' })
    expect(addCategory('class', 'Users', '#7A2E00', 'x')(s)).toMatchObject({ ok: false, error: [{ path: 'name' }] })
    expect(addCategory('', 'Users', '#7A2E00', 'x')(s)).toMatchObject({ ok: false, error: [{ path: 'name' }] })
    expect(addCategory('Fun', 'Users', '#FFFF00', 'x')(s)).toMatchObject({ ok: false, error: [{ path: 'color' }] })
  })

  it('the stored schema still rejects a color that is not #RRGGBB', () => {
    const s = buildDemoSnapshot()
    const broken = { ...s, categories: s.categories.map((c, i) => (i === 0 ? { ...c, color: 'red' } : c)) }
    expect(parseSnapshot(broken).ok).toBe(false)
  })
})

describe('AT-18 custom accent (app-wide color)', () => {
  it('derives a darker hover, a light tint and white button text', () => {
    const t = deriveAccentTokens('#0F5FA6')
    expect(t.onAccent).toBe('#FFFFFF')
    expect(contrastRatio(t.onAccent, t.accentHover)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(t.accent, t.accentSoft)).toBeGreaterThanOrEqual(4.5)
  })

  it('accepts readable accents and explains too-light ones with the ratio', () => {
    expect(accentProblems('#0F5FA6')).toMatchObject({ ok: true, message: null })
    expect(parseAccent('#0f5fa6')).toBe('#0F5FA6')
    const bad = accentProblems('#7DA6D9')
    expect(bad.ok).toBe(false)
    expect(bad.message).toBe('This color is too light for buttons and links. Choose a darker shade.')
    expect(bad.detail).toMatch(/^Contrast \d\.\d:1, needs 4\.5:1$/)
    expect(parseAccent('#7DA6D9')).toBeNull()
    expect(parseAccent('blue')).toBeNull()
  })

  it('saves the accent with the custom palette and a preset clears it', () => {
    const s = buildDemoSnapshot()
    const custom = ok(s, setCategoryColors({}, 'custom', '#0f5fa6'))
    expect(custom.preferences).toMatchObject({ paletteId: 'custom', customAccent: '#0F5FA6' })
    expect(ok(custom, setCategoryColors({ 'cat-class': '#003A8C' })).preferences.customAccent).toBe('#0F5FA6')
    const preset = ok(custom, applyPalette('muted'))
    expect(preset.preferences.paletteId).toBe('muted')
    expect(preset.preferences.customAccent).toBeUndefined()
    expect(parseSnapshot(custom).ok).toBe(true)
  })

  it('rejects an unreadable accent without changing anything', () => {
    const s = buildDemoSnapshot()
    expect(setCategoryColors({}, 'custom', '#7DA6D9')(s)).toMatchObject({ ok: false, error: [{ path: 'accent' }] })
  })
})

describe('FR-024 custom accent in dark mode', () => {
  const DARK_PAGE = '#14151F'
  const DARK_CARD = '#1E2030'
  for (const accent of ['#0F5FA6', '#5B46C5', '#003A8C', '#7A2E00', '#1F2937', '#087F5B']) {
    it(`derives readable dark tokens from ${accent}`, () => {
      const t = deriveAccentTokens(accent, 'dark')
      expect(contrastRatio(t.accent, DARK_PAGE)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(t.accent, DARK_CARD)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(t.accent, t.accentSoft)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(t.onAccent, t.accentHover)).toBeGreaterThanOrEqual(4.5)
    })
  }
})
