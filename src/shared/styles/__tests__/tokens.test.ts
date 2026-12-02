// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { DEFAULT_CATEGORIES } from '../../../core/model/defaults'
import { contrastRatio } from '../../../core/appearance/color'
import { DARK_HIGH_CONTRAST_TOKENS, DARK_TOKENS, HIGH_CONTRAST_TOKENS, LIGHT_TOKENS, TOKEN_CSS_NAMES } from '../tokens'

const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')

describe('AT-28 theme token contrast', () => {
  for (const [name, t] of [['light', LIGHT_TOKENS], ['high contrast', HIGH_CONTRAST_TOKENS], ['dark', DARK_TOKENS], ['dark high contrast', DARK_HIGH_CONTRAST_TOKENS]] as const) {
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

  it('high contrast is stronger than its base: text 7:1 and borders 7:1', () => {
    for (const t of [HIGH_CONTRAST_TOKENS, DARK_HIGH_CONTRAST_TOKENS]) {
      expect(contrastRatio(t.textPrimary, t.surfaceCard)).toBeGreaterThanOrEqual(7)
      expect(contrastRatio(t.textMuted, t.surfaceCard)).toBeGreaterThanOrEqual(7)
      expect(contrastRatio(t.border, t.surfaceCard)).toBeGreaterThanOrEqual(7)
      expect(contrastRatio(t.focusRing, t.surfaceCard)).toBeGreaterThanOrEqual(7)
    }
  })
  it('keeps the dark tokens in tokens.css, and high contrast independent of the appearance', () => {
    for (const [key, cssName] of Object.entries(TOKEN_CSS_NAMES)) {
      expect(css, `${cssName} dark`).toMatch(new RegExp(`${cssName}:\\s*${DARK_TOKENS[key as keyof typeof DARK_TOKENS]};`, 'i'))
      expect(css, `${cssName} dark high contrast`).toMatch(new RegExp(`${cssName}:\\s*${DARK_HIGH_CONTRAST_TOKENS[key as keyof typeof DARK_HIGH_CONTRAST_TOKENS]};`, 'i'))
    }
    expect(css).toContain(":root[data-scheme='dark']")
    expect(css).toContain(":root[data-contrast='high']")
    expect(css).toContain(":root[data-scheme='dark'][data-contrast='high']")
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
