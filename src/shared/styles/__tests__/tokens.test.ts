// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { DEFAULT_CATEGORIES } from '../../../core/model/defaults'
import { contrastRatio } from '../../../core/palette/contrast'
import { PALETTES } from '../../../core/palette/presets'
import { DARK_CATEGORY_LIFT, DARK_HIGH_CONTRAST_TOKENS, DARK_TOKENS, HIGH_CONTRAST_TOKENS, LIGHT_TOKENS, PALETTE_TOKENS, TOKEN_CSS_NAMES } from '../tokens'

const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')

const THEMES = [
  ['light', LIGHT_TOKENS],
  ['high contrast', HIGH_CONTRAST_TOKENS],
  ['dark high contrast', DARK_HIGH_CONTRAST_TOKENS],
  ...Object.entries(PALETTE_TOKENS).map(([id, tokens]) => [`palette ${id}`, tokens] as const),
  ...Object.entries(DARK_TOKENS).map(([id, tokens]) => [`dark ${id}`, tokens] as const),
] as const

describe('AT-28 theme token contrast', () => {
  for (const [name, t] of THEMES) {
    describe(name, () => {
      it('meets 4.5:1 for body and muted text on page and card', () => {
        expect(contrastRatio(t.textPrimary, t.surfacePage)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.textMuted, t.surfacePage)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.textMuted, t.surfaceCard)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.textMuted, t.surfaceMuted)).toBeGreaterThanOrEqual(4.5)
      })

      it('meets 4.5:1 for button text and selected segments', () => {
        expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.onAccent, t.accentHover)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.accent, t.accentSoft)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.onAccent, t.danger)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.danger, t.surfaceCard)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.success, t.surfaceCard)).toBeGreaterThanOrEqual(4.5)
      })

      it('meets 3:1 for control borders and the focus ring', () => {
        expect(contrastRatio(t.borderControl, t.surfacePage)).toBeGreaterThanOrEqual(3)
        expect(contrastRatio(t.borderControl, t.surfaceCard)).toBeGreaterThanOrEqual(3)
        expect(contrastRatio(t.focusRing, t.surfacePage)).toBeGreaterThanOrEqual(3)
        expect(contrastRatio(t.focusRing, t.surfaceCard)).toBeGreaterThanOrEqual(3)
      })
    })
  }

  it('keeps white text readable on every default category color', () => {
    for (const c of DEFAULT_CATEGORIES) expect(contrastRatio('#FFFFFF', c.color), c.name).toBeGreaterThanOrEqual(4.5)
  })

  it('uses a 2px focus outline normally and 3px in high contrast (FR-018)', () => {
    const [light, hc] = [...css.matchAll(/--focus-width:\s*(\d+)px;/g)].map((m) => Number(m[1]))
    expect(light).toBe(2)
    expect(hc).toBe(3)
  })

  it('keeps every palette preset category color readable and visible on that palette (FR-017)', () => {
    for (const p of PALETTES) {
      const t = p.id === 'default' ? LIGHT_TOKENS : PALETTE_TOKENS[p.id]
      expect(t.surfaceCard, `${p.id} card stays white for category tints`).toBe('#FFFFFF')
      for (const [cat, hex] of Object.entries(p.colors)) {
        expect(contrastRatio(hex, '#FFFFFF'), `${p.id}/${cat} on white`).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(hex, t.surfacePage), `${p.id}/${cat} on page`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('keeps each [data-palette] block in tokens.css in sync with PALETTE_TOKENS', () => {
    for (const [id, tokens] of Object.entries(PALETTE_TOKENS)) {
      const block = new RegExp(`\\[data-palette='${id}'\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
      expect(block, `${id} block exists`).not.toBe('')
      for (const [key, cssName] of Object.entries(TOKEN_CSS_NAMES)) {
        expect(block, `${id} ${cssName}`).toMatch(new RegExp(`${cssName}:\\s*${tokens[key as keyof typeof tokens]};`, 'i'))
      }
    }
  })

  it('keeps each dark block in tokens.css in sync with DARK_TOKENS (FR-024)', () => {
    for (const [id, tokens] of Object.entries(DARK_TOKENS)) {
      const selector = id === 'default' ? "\\[data-scheme='dark'\\]" : `\\[data-scheme='dark'\\]\\[data-palette='${id}'\\]`
      const block = new RegExp(`${selector}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
      expect(block, `${id} dark block exists`).not.toBe('')
      for (const [key, cssName] of Object.entries(TOKEN_CSS_NAMES)) {
        expect(block, `dark ${id} ${cssName}`).toMatch(new RegExp(`${cssName}:\\s*${tokens[key as keyof typeof tokens]};`, 'i'))
      }
    }
    expect(css).toMatch(/--cat-lift:\s*55%/)
    expect(DARK_CATEGORY_LIFT).toBe(55)
    expect(css).toMatch(/\[data-scheme='dark'\]\s*\{[^}]*color-scheme:\s*dark;/)
  })

  it('keeps every category color ≥4.5:1 on every dark card after the lift, even a near-black one', () => {
    const lift = (hex: string) => {
      const mixed = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - DARK_CATEGORY_LIFT / 100) + 255 * (DARK_CATEGORY_LIFT / 100)))
      return `#${mixed.map((n) => n.toString(16).padStart(2, '0')).join('')}`
    }
    const colors = ['#000000', ...PALETTES.flatMap((p) => Object.values(p.colors))]
    for (const t of Object.values(DARK_TOKENS)) for (const c of colors) expect(contrastRatio(lift(c), t.surfaceCard), c).toBeGreaterThanOrEqual(4.5)
  })

  it('declares dark mode after palettes and before high contrast', () => {
    const dark = css.indexOf("[data-scheme='dark'] {")
    expect(dark).toBeGreaterThan(css.indexOf("[data-palette='muted']"))
    expect(dark).toBeLessThan(css.indexOf("[data-theme='high-contrast']"))
  })

  it('declares the high contrast theme after every palette so high contrast wins', () => {
    const hc = css.indexOf("[data-theme='high-contrast']")
    for (const id of Object.keys(PALETTE_TOKENS)) expect(css.indexOf(`[data-palette='${id}']`)).toBeLessThan(hc)
  })

  it('keeps tokens.css in sync with tokens.ts', () => {
    for (const [key, cssName] of Object.entries(TOKEN_CSS_NAMES)) {
      const light = LIGHT_TOKENS[key as keyof typeof LIGHT_TOKENS]
      const hc = HIGH_CONTRAST_TOKENS[key as keyof typeof HIGH_CONTRAST_TOKENS]
      expect(css, `${cssName} light`).toMatch(new RegExp(`${cssName}:\\s*${light};`, 'i'))
      expect(css, `${cssName} high contrast`).toMatch(new RegExp(`${cssName}:\\s*${hc};`, 'i'))
    }
  })
})

describe('FR-018 high contrast in dark mode (ADR-080)', () => {
  const block = () => /\[data-theme='high-contrast'\]\[data-scheme='dark'\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
  it('has a dark high contrast block in sync with DARK_HIGH_CONTRAST_TOKENS, after both base themes', () => {
    expect(block()).not.toBe('')
    for (const [key, cssName] of Object.entries(TOKEN_CSS_NAMES)) {
      expect(block(), cssName).toMatch(new RegExp(`${cssName}:\\s*${DARK_HIGH_CONTRAST_TOKENS[key as keyof typeof DARK_HIGH_CONTRAST_TOKENS]};`, 'i'))
    }
    expect(block()).toMatch(/color-scheme:\s*dark;/)
    expect(block()).toMatch(/--cat-lift:\s*55%;/)
    const at = css.indexOf("[data-theme='high-contrast'][data-scheme='dark']")
    expect(at).toBeGreaterThan(css.indexOf("[data-theme='high-contrast'] {"))
    expect(at).toBeGreaterThan(css.indexOf("[data-scheme='dark'][data-palette='muted']"))
  })
  it('is at least as strong as light high contrast: text, borders, controls and focus at 7:1 or more', () => {
    for (const t of [HIGH_CONTRAST_TOKENS, DARK_HIGH_CONTRAST_TOKENS]) {
      for (const fg of [t.textPrimary, t.textMuted, t.border, t.borderControl, t.focusRing, t.accent]) {
        expect(contrastRatio(fg, t.surfaceCard)).toBeGreaterThanOrEqual(7)
        expect(contrastRatio(fg, t.surfacePage)).toBeGreaterThanOrEqual(7)
      }
      expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(7)
    }
  })
})
