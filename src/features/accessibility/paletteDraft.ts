import type { Category, Id } from '../../core/model/types'
import { colorProblems, parseUserColor, rgbOf } from '../../core/palette/validateColor'
import { accentProblems } from '../../core/palette/accent'
import { PALETTES, type PaletteId } from '../../core/palette/presets'

/** What the user typed for one category; kept as text so nothing typed is ever lost (A11Y-005). */
export interface ColorDraft {
  hex: string
  r: string
  g: string
  b: string
}
export type PaletteDraft = Record<Id, ColorDraft>

export function draftFromHex(hex: string): ColorDraft {
  const { r, g, b } = rgbOf(hex)
  return { hex, r: String(r), g: String(g), b: String(b) }
}

export function draftFrom(categories: readonly Category[]): PaletteDraft {
  return Object.fromEntries(categories.map((c) => [c.id, draftFromHex(c.color)]))
}

export const BAD_FORMAT = 'Enter a color as #RRGGBB or three numbers from 0 to 255'

/** The normalized color, or why it cannot be used. */
export function checkDraft(d: ColorDraft, kind: 'category' | 'accent' = 'category'): { hex: string | null; error: string | null; status: string | null } {
  const hex = parseUserColor(d.hex)
  if (!hex) return { hex: null, error: BAD_FORMAT, status: null }
  const check = kind === 'accent' ? accentProblems(hex) : colorProblems(hex)
  return check.ok ? { hex, error: null, status: check.detail } : { hex: null, error: `${check.message ?? ''} ${check.detail}`, status: null }
}

/** The preset whose colors the draft's default categories match exactly, else "custom". */
export function matchingPreset(draft: PaletteDraft): PaletteId | 'custom' {
  const found = PALETTES.find((p) => Object.entries(p.colors).every(([id, hex]) => parseUserColor(draft[id]?.hex ?? '') === hex))
  return found?.id ?? 'custom'
}
