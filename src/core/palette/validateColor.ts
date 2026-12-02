import { contrastRatio, readableTextColor } from './contrast'

export const MIN_TEXT_CONTRAST = 4.5
export const MIN_UI_CONTRAST = 3
export const TOO_LIGHT_MESSAGE = 'This color is too light to read. Choose a darker shade.'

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

export interface ColorCheck {
  ok: boolean
  againstWhite: number
  againstCard: number
  message: string | null
  /** "Contrast 2.1:1, needs 4.5:1", given as text so the reason never depends on color. */
  detail: string
}

/**
 * Category colors carry white text (badges) and must stand out on the card as a non-text indicator (A11Y-004):
 * ≥4.5:1 against white and ≥3:1 against the card surface.
 */
export function colorProblems(hex: string, surfaces: { card: string } = { card: '#FFFFFF' }): ColorCheck {
  const againstWhite = contrastRatio(hex, '#FFFFFF')
  const againstCard = contrastRatio(hex, surfaces.card)
  const ok = againstWhite >= MIN_TEXT_CONTRAST && againstCard >= MIN_UI_CONTRAST
  const shown = Math.floor(againstWhite * 10) / 10
  return {
    ok,
    againstWhite,
    againstCard,
    message: ok ? null : TOO_LIGHT_MESSAGE,
    detail: ok ? `Readable · ${shown.toFixed(1)}:1` : `Contrast ${shown.toFixed(1)}:1, needs ${MIN_TEXT_CONTRAST.toFixed(1)}:1`,
  }
}

/** Black or white text, whichever reads better on `hex`; text color is computed, never assumed. */
export function safeTextOn(hex: string): '#000000' | '#FFFFFF' {
  return readableTextColor(hex)
}
