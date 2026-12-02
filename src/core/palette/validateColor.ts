import { contrastRatio, readableTextColor } from './contrast'

export const MIN_TEXT_CONTRAST = 4.5
export const MIN_UI_CONTRAST = 3
export const TOO_LIGHT_MESSAGE = 'This color cannot be made readable. Choose another color.'

const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase()

/** Normalize #RGB, #RRGGBB or three 0–255 integers to #RRGGBB; null when invalid (A11Y-015 text input). */
export function parseUserColor(input: string | { r: number; g: number; b: number }): string | null {
  if (typeof input !== 'string') {
    const channels = [input.r, input.g, input.b]
    if (!channels.every((c) => Number.isInteger(c) && c >= 0 && c <= 255)) return null
    return `#${channels.map(toHex).join('')}`
  }
  const value = input.trim()
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value)
  if (short) return `#${short.slice(1).map((c) => (c + c).toUpperCase()).join('')}`
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null
}

export function rgbOf(hex: string): { r: number; g: number; b: number } {
  return { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16) }
}

/** The darkest light surface a category icon, swatch or stripe is drawn on (muted surfaces of every light palette). */
export const DARKEST_LIGHT_SURFACE = '#EBEAE5'
/** `hex` mixed with black: `share` 0 is the color itself, 1 is black. */
export function darken(hex: string, share: number): string {
  const { r, g, b } = rgbOf(hex)
  return `#${[r, g, b].map((c) => toHex(Math.round(c * (1 - share)))).join('')}`
}
/**
 * The category color for small marks on light surfaces (icons, swatches, card stripes): the color itself when it is
 * already ≥3:1 against every light surface (WCAG 1.4.11), else just enough darker to get there. Light category colors
 * are allowed for cards, whose text is chosen black or white; only their small marks are adjusted. The saved color
 * never changes, and dark mode lifts marks separately (categoryInk).
 */
export function inkFor(hex: string): string {
  for (let step = 0; step <= 20; step++) {
    const ink = darken(hex, step / 20)
    if (contrastRatio(ink, DARKEST_LIGHT_SURFACE) >= MIN_UI_CONTRAST) return ink
  }
  return '#000000'
}
export interface ColorCheck {
  ok: boolean
  /** The card text color chosen for this background, and its contrast (needs ≥4.5:1). */
  cardText: '#000000' | '#FFFFFF'
  cardTextContrast: number
  /** Contrast of the icon/stripe color (`inkFor`) on the darkest light surface (needs ≥3:1). */
  markContrast: number
  /** The mark color had to be darkened from the chosen color. */
  markAdjusted: boolean
  message: string | null
  /** "Card text: black · 12.4:1", given as text so the result never depends on color. */
  detail: string
}
/**
 * Category colors fill solid event cards, so light and dark colors are both fine: the card text is chosen black or
 * white for the best contrast (WCAG 1.4.3, ≥4.5:1), and small marks on light surfaces use `inkFor` (WCAG 1.4.11, ≥3:1).
 * Both are measured here; a color fails only if either cannot be met.
 */
export function colorProblems(hex: string): ColorCheck {
  const cardText = readableTextColor(hex)
  const cardTextContrast = contrastRatio(cardText, hex)
  const ink = inkFor(hex)
  const markContrast = contrastRatio(ink, DARKEST_LIGHT_SURFACE)
  const ok = cardTextContrast >= MIN_TEXT_CONTRAST && markContrast >= MIN_UI_CONTRAST
  const shown = Math.floor(cardTextContrast * 10) / 10
  const markAdjusted = ink !== hex.toUpperCase()
  return {
    ok,
    cardText,
    cardTextContrast,
    markContrast,
    markAdjusted,
    message: ok ? null : TOO_LIGHT_MESSAGE,
    detail: ok
      ? `Card text: ${cardText === '#000000' ? 'black' : 'white'} · ${shown.toFixed(1)}:1${markAdjusted ? ' · icons shown a little darker' : ''}`
      : `Contrast ${shown.toFixed(1)}:1, needs ${MIN_TEXT_CONTRAST.toFixed(1)}:1`,
  }
}
/** Black or white text, whichever reads better on `hex`; text color is computed, never assumed. */
export function safeTextOn(hex: string): '#000000' | '#FFFFFF' {
  return readableTextColor(hex)
}
