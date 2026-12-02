import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { parseSnapshot } from '../../model/schemas'
import type { AppSnapshot } from '../../model/types'
import { addCategory, applyPalette, setCategoryColors } from '../../services/palette'
import { contrastRatio } from '../contrast'
import { PALETTES } from '../presets'
import { colorProblems, parseUserColor, safeTextOn } from '../validateColor'

const PAGE = '#F6F7FB'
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
        expect(contrastRatio(hex, PAGE)).toBeGreaterThanOrEqual(4.5)
      }
    })
  }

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
