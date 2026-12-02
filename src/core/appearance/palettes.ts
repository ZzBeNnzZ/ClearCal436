import { DEFAULT_CATEGORIES } from '../model/defaults'
import type { AppSnapshot, Appearance, Category, Id, Preferences, Scheme } from '../model/types'
import { contrastRatio, normalizeColor } from './color'

/**
 * Appearance (ADR-048). Category colors are resolved at display time from display-only preferences, so changing the
 * appearance never edits stored categories, never touches scheduling data and never enters Undo history.
 * `Category.color` stays the default (light) color and the fallback for unknown categories.
 */
export const APPEARANCE_LABEL: Record<Appearance, string> = { light: 'Light', dark: 'Dark', colorblind: 'Colorblind-friendly', custom: 'Custom' }

export const LIGHT_COLORS: Record<Id, string> = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.id, c.color]))

/** Lighter variants that keep at least 3:1 against the dark card surface. */
export const DARK_COLORS: Record<Id, string> = {
  'cat-class': '#7AB0F0',
  'cat-homework': '#4CC9A0',
  'cat-meetings': '#B79CF0',
  'cat-personal': '#F0A860',
  'cat-exercise': '#E6C34F',
  'cat-work': '#9AA9C4',
  'cat-other': '#A0A7B5',
}

/**
 * Chosen by searching for seven colors that keep at least 4.5:1 against white and stay at least 20 apart (CIE76) under
 * normal vision, protanopia, deuteranopia and tritanopia. Lightness differs as well as hue, and every category also
 * keeps its icon, so color is never the only cue.
 */
export const COLORBLIND_COLORS: Record<Id, string> = {
  'cat-class': '#007AA3',
  'cat-homework': '#806000',
  'cat-meetings': '#AC26D9',
  'cat-personal': '#800020',
  'cat-exercise': '#0000FF',
  'cat-work': '#52188B',
  'cat-other': '#800060',
}

/** The card surface each base appearance draws category colors on. Mirrors tokens.ts. */
export const CARD_SURFACE: Record<Scheme, string> = { light: '#FFFFFF', dark: '#1B1D2B' }
/** Non-text contrast (icons, borders, swatches) that a category color must keep against the surface. */
export const MIN_COLOR_CONTRAST = 3

type Display = Pick<Preferences, 'appearance' | 'customPalette'>

export const appearanceOf = (p: Display): Appearance => p.appearance ?? 'light'
/** Light or dark surfaces: Dark is dark, Custom follows its base, everything else is light. */
export function schemeOf(p: Display): Scheme {
  const a = appearanceOf(p)
  return a === 'dark' ? 'dark' : a === 'custom' ? (p.customPalette?.base ?? 'light') : 'light'
}
export const customBase = (p: Display): Scheme => p.customPalette?.base ?? 'light'

export function presetColor(scheme: Scheme, category: Category): string {
  return scheme === 'dark' ? (DARK_COLORS[category.id] ?? category.color) : category.color
}

export type ColorCheck = { ok: true; hex: string } | { ok: false; message: string }
/** Accept #RGB, #RRGGBB or rgb(r, g, b) and require the color to stay visible on the base surface. */
export function checkCustomColor(input: string, base: Scheme): ColorCheck {
  const hex = normalizeColor(input)
  if (!hex) return { ok: false, message: 'Enter a color as #RRGGBB, #RGB or rgb(red, green, blue), with each value from 0 to 255.' }
  if (contrastRatio(hex, CARD_SURFACE[base]) < MIN_COLOR_CONTRAST) {
    return { ok: false, message: `This color is too ${base === 'light' ? 'light' : 'dark'} to see on the ${base} background. Choose a ${base === 'light' ? 'darker' : 'lighter'} one.` }
  }
  return { ok: true, hex }
}

/** The color to draw a category in. A stored custom color that is unreadable on its base falls back to the preset. */
export function effectiveColor(p: Display, category: Category): string {
  switch (appearanceOf(p)) {
    case 'dark':
      return presetColor('dark', category)
    case 'colorblind':
      return COLORBLIND_COLORS[category.id] ?? category.color
    case 'custom': {
      const base = customBase(p)
      const own = p.customPalette?.colors[category.id]
      const checked = own === undefined ? null : checkCustomColor(own, base)
      return checked?.ok ? checked.hex : presetColor(base, category)
    }
    default:
      return category.color
  }
}

const cache = new WeakMap<object, { key: string; value: Category[] }>()
/** The snapshot's categories with display colors applied. Cached per categories array and appearance. */
export function effectiveCategories(s: Pick<AppSnapshot, 'categories' | 'preferences'>): Category[] {
  const key = JSON.stringify([s.preferences.appearance, s.preferences.customPalette])
  const hit = cache.get(s.categories)
  if (hit?.key === key) return hit.value
  const value = s.categories.map((c) => ({ ...c, color: effectiveColor(s.preferences, c) }))
  cache.set(s.categories, { key, value })
  return value
}
