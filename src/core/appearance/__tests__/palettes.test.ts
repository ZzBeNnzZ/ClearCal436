import { DEFAULT_CATEGORIES } from '../../model/defaults'
import type { Category, Preferences } from '../../model/types'
import { colorDifference, contrastRatio, normalizeColor, toHex } from '../color'
import { APPEARANCE_LABEL, appearanceOf, CARD_SURFACE, checkCustomColor, COLORBLIND_COLORS, DARK_COLORS, effectiveCategories, effectiveColor, schemeOf } from '../palettes'

const cat = (id: string): Category => DEFAULT_CATEGORIES.find((c) => c.id === id) as Category
const prefs = (over: Partial<Pick<Preferences, 'appearance' | 'customPalette'>>) => over

describe('FR-017 preset palettes', () => {
  it('has a color for every default category in every preset', () => {
    for (const c of DEFAULT_CATEGORIES) {
      expect(DARK_COLORS[c.id], c.name).toBeDefined()
      expect(COLORBLIND_COLORS[c.id], c.name).toBeDefined()
    }
  })
  it('keeps dark colors visible against the dark card (3:1)', () => {
    for (const [id, color] of Object.entries(DARK_COLORS)) expect(contrastRatio(color, CARD_SURFACE.dark), id).toBeGreaterThanOrEqual(3)
  })
  it('keeps colorblind colors readable with white text (4.5:1) and visible on white', () => {
    for (const [id, color] of Object.entries(COLORBLIND_COLORS)) {
      expect(contrastRatio(color, '#FFFFFF'), id).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('keeps colorblind colors distinguishable for normal vision, protanopia, deuteranopia and tritanopia', () => {
    const entries = Object.entries(COLORBLIND_COLORS)
    for (const vision of [undefined, 'protanopia', 'deuteranopia', 'tritanopia'] as const) {
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const [a, ca] = entries[i] as [string, string]
          const [b, cb] = entries[j] as [string, string]
          expect(colorDifference(ca, cb, vision), `${a}/${b} ${vision ?? 'normal'}`).toBeGreaterThanOrEqual(20)
        }
      }
    }
  })
  it('the default categories are less distinguishable than the colorblind palette under deuteranopia', () => {
    const min = (colors: string[]) => Math.min(...colors.flatMap((a, i) => colors.slice(i + 1).map((b) => colorDifference(a, b, 'deuteranopia'))))
    expect(min(Object.values(COLORBLIND_COLORS))).toBeGreaterThan(min(DEFAULT_CATEGORIES.map((c) => c.color)))
  })
  it('simulation leaves greys alone and the color difference is zero for equal colors', () => {
    expect(colorDifference('#808080', '#808080', 'deuteranopia')).toBe(0)
    expect(colorDifference('#808080', '#808080')).toBe(0)
  })
})

describe('FR-017 color input', () => {
  it('accepts #RGB, #RRGGBB and rgb() and normalizes to upper-case #RRGGBB', () => {
    expect(normalizeColor('#26a')).toBe('#2266AA')
    expect(normalizeColor(' #2563a9 ')).toBe('#2563A9')
    expect(normalizeColor('rgb(37, 99, 169)')).toBe('#2563A9')
    expect(toHex({ r: 0, g: 0, b: 0 })).toBe('#000000')
  })
  it('rejects everything else', () => {
    for (const bad of ['', 'red', '#12', '#12345', '#GGGGGG', 'rgb(300, 0, 0)', 'rgb(1,2)', '2563A9', 'rgb(-1, 0, 0)']) expect(checkCustomColor(bad, 'light'), bad).toMatchObject({ ok: false })
    const r = checkCustomColor('nope', 'light')
    expect(r.ok ? '' : r.message).toMatch(/#RRGGBB/)
  })
  it('requires 3:1 against the base so icons and borders stay visible', () => {
    expect(checkCustomColor('#FFFF99', 'light')).toMatchObject({ ok: false })
    expect(checkCustomColor('#111122', 'dark')).toMatchObject({ ok: false })
    expect(checkCustomColor('#2563A9', 'light')).toEqual({ ok: true, hex: '#2563A9' })
    expect(checkCustomColor('#FFFF99', 'dark')).toEqual({ ok: true, hex: '#FFFF99' })
    const tooLight = checkCustomColor('#FFFF99', 'light')
    expect(tooLight.ok ? '' : tooLight.message).toMatch(/too light.*darker/)
  })
})

describe('FR-017 resolving category colors', () => {
  it('light keeps the stored colors, dark and colorblind use their presets', () => {
    const c = cat('cat-class')
    expect(effectiveColor(prefs({}), c)).toBe(c.color)
    expect(effectiveColor(prefs({ appearance: 'light' }), c)).toBe(c.color)
    expect(effectiveColor(prefs({ appearance: 'dark' }), c)).toBe(DARK_COLORS['cat-class'])
    expect(effectiveColor(prefs({ appearance: 'colorblind' }), c)).toBe(COLORBLIND_COLORS['cat-class'])
  })
  it('custom uses its own color, else the base preset, and ignores colors unreadable on the base', () => {
    const c = cat('cat-class')
    expect(effectiveColor(prefs({ appearance: 'custom', customPalette: { base: 'light', colors: { 'cat-class': '#AA0000' } } }), c)).toBe('#AA0000')
    expect(effectiveColor(prefs({ appearance: 'custom', customPalette: { base: 'light', colors: {} } }), c)).toBe(c.color)
    expect(effectiveColor(prefs({ appearance: 'custom', customPalette: { base: 'dark', colors: {} } }), c)).toBe(DARK_COLORS['cat-class'])
    expect(effectiveColor(prefs({ appearance: 'custom', customPalette: { base: 'dark', colors: { 'cat-class': '#101018' } } }), c)).toBe(DARK_COLORS['cat-class'])
    expect(effectiveColor(prefs({ appearance: 'custom' }), c)).toBe(c.color)
  })
  it('chooses light or dark surfaces from the appearance', () => {
    expect(schemeOf(prefs({}))).toBe('light')
    expect(schemeOf(prefs({ appearance: 'dark' }))).toBe('dark')
    expect(schemeOf(prefs({ appearance: 'colorblind' }))).toBe('light')
    expect(schemeOf(prefs({ appearance: 'custom', customPalette: { base: 'dark', colors: {} } }))).toBe('dark')
    expect(appearanceOf(prefs({}))).toBe('light')
    expect(Object.keys(APPEARANCE_LABEL)).toEqual(['light', 'dark', 'colorblind', 'custom'])
  })
  it('does not modify the stored categories, and caches per appearance', () => {
    const categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }))
    const before = JSON.stringify(categories)
    const dark = effectiveCategories({ categories, preferences: { appearance: 'dark' } as Preferences })
    expect(JSON.stringify(categories)).toBe(before)
    expect(dark[0]?.color).toBe(DARK_COLORS['cat-class'])
    expect(effectiveCategories({ categories, preferences: { appearance: 'dark' } as Preferences })).toBe(dark)
    expect(effectiveCategories({ categories, preferences: { appearance: 'light' } as Preferences })[0]?.color).toBe(categories[0]?.color)
  })
})
