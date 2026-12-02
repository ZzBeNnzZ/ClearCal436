// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { DEFAULT_CATEGORIES } from '../../../core/model/defaults'
import { contrastRatio, readableTextColor } from '../../../core/palette/contrast'
import { PALETTES } from '../../../core/palette/presets'
import { DARK_CATEGORY_LIFT } from '../../../shared/styles/tokens'
import { cardColorStyle } from '../cardColors'

const css = readFileSync(new URL('../../../shared/styles/index.css', import.meta.url), 'utf8')
/** color-mix(in srgb, c, white L%) as the browser computes it. */
function lifted(hex: string, lift = DARK_CATEGORY_LIFT): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c * (1 - lift / 100) + 255 * (lift / 100)))
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}
const allColors = [...DEFAULT_CATEGORIES.map((c) => c.color), ...PALETTES.flatMap((p) => Object.values(p.colors))]

describe('solid category cards stay readable (A11Y-004)', () => {
  it('light: the chosen black or white text is at least 4.5:1 on every preset category color', () => {
    for (const color of allColors) expect(contrastRatio(readableTextColor(color), color), color).toBeGreaterThanOrEqual(4.5)
  })
  it('light: any custom color gets text of at least 4.5:1, because the better of black and white always is', () => {
    for (let v = 0; v < 0x1000000; v += 0x0f0f0f + 0x010101 * 7) {
      const hex = `#${v.toString(16).padStart(6, '0')}`
      expect(contrastRatio(readableTextColor(hex), hex), hex).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('dark: black text is at least 6:1 on every lifted color, including black itself', () => {
    for (const color of [...allColors, '#000000', '#1A1A1A', '#002200']) expect(contrastRatio('#000000', lifted(color)), color).toBeGreaterThanOrEqual(6)
  })
  it('sets the card variables from the category color, with the readable light-mode text color', () => {
    expect(cardColorStyle('#2563A9')).toEqual({
      '--card-bg': 'color-mix(in srgb, #2563A9, white var(--cat-lift, 0%))',
      '--card-ink': 'color-mix(in srgb, #2563A9, white var(--cat-lift, 0%))',
      '--card-fg-light': '#FFFFFF',
    })
    expect(cardColorStyle('#F0A860')['--card-fg-light' as keyof ReturnType<typeof cardColorStyle>]).toBe('#000000')
  })
  it('re-points text, border and surface tokens inside cards, uses black on dark cards, and high contrast overrides both', () => {
    expect(css).toMatch(/\.event-card\s*\{[^}]*background:\s*var\(--card-bg[^}]*color:\s*var\(--card-fg\);/)
    expect(css).toMatch(/\.event-card > \*\s*\{[^}]*--text-primary:\s*var\(--card-fg\);[^}]*--surface-card:\s*var\(--card-bg\);/)
    expect(css).toMatch(/\[data-scheme='dark'\] \.event-card\s*\{[^}]*--card-fg:\s*#000000;/)
    expect(css).toMatch(/\[data-theme='high-contrast'\] \.event-card\s*\{[^}]*--card-fg:\s*var\(--text-primary\) !important;[^}]*--card-bg:\s*var\(--surface-card\) !important;/)
  })
})

describe('fixed events and flexible tasks stay distinguishable in every appearance', () => {
  // Every category color the user can end up with: each preset, plus user-defined colors (any color that passes the
  // custom palette check is a valid input here; we sweep a broad grid).
  const userColors: string[] = []
  for (let r = 0; r <= 255; r += 51) for (let g = 0; g <= 255; g += 51) for (let b = 0; b <= 255; b += 51) userColors.push(`#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`)
  const colors = [...allColors, ...userColors]
  const appearances = [
    { name: 'light (Light or Match my device on a light device)', bg: (c: string) => c, fg: (c: string) => readableTextColor(c) },
    { name: 'dark (Dark or Match my device on a dark device)', bg: (c: string) => lifted(c), fg: () => '#000000' },
  ]
  for (const a of appearances) {
    it(`${a.name}: the flexible task's dashed border is at least 3:1 against the card fill, for presets and custom colors`, () => {
      for (const c of colors) expect(contrastRatio(a.fg(c), a.bg(c)), c).toBeGreaterThanOrEqual(3)
    })
  }
  it('high contrast (light and dark): cards use page surface and text, so the border is at least 7:1', async () => {
    const { HIGH_CONTRAST_TOKENS, DARK_HIGH_CONTRAST_TOKENS } = await import('../../../shared/styles/tokens')
    for (const t of [HIGH_CONTRAST_TOKENS, DARK_HIGH_CONTRAST_TOKENS]) expect(contrastRatio(t.textPrimary, t.surfaceCard)).toBeGreaterThanOrEqual(7)
  })
  it('defines a 2px dashed flexible border in the card foreground; fixed cards keep no such rule', () => {
    expect(css).toMatch(/\.event-card--flexible\s*\{[^}]*border-width:\s*2px;[^}]*border-style:\s*dashed;[^}]*border-color:\s*var\(--card-fg\);/)
    // High contrast keeps the dashed style (it only sets width and color for all cards).
    const hc = /\[data-theme='high-contrast'\] \.event-card\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(hc).not.toMatch(/border-style/)
  })
})
