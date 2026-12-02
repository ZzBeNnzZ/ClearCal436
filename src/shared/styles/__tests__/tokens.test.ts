// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { DEFAULT_CATEGORIES } from '../../../core/model/defaults'
import { contrastRatio } from '../../../core/palette/contrast'
import { HIGH_CONTRAST_TOKENS, LIGHT_TOKENS, TOKEN_CSS_NAMES } from '../tokens'

const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')

describe('AT-28 theme token contrast', () => {
  for (const [name, t] of [['light', LIGHT_TOKENS], ['high contrast', HIGH_CONTRAST_TOKENS]] as const) {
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

  it('keeps tokens.css in sync with tokens.ts', () => {
    for (const [key, cssName] of Object.entries(TOKEN_CSS_NAMES)) {
      const light = LIGHT_TOKENS[key as keyof typeof LIGHT_TOKENS]
      const hc = HIGH_CONTRAST_TOKENS[key as keyof typeof HIGH_CONTRAST_TOKENS]
      expect(css, `${cssName} light`).toMatch(new RegExp(`${cssName}:\\s*${light};`, 'i'))
      expect(css, `${cssName} high contrast`).toMatch(new RegExp(`${cssName}:\\s*${hc};`, 'i'))
    }
  })
})
