import { contrastRatio, readableTextColor } from './contrast'
import { MIN_TEXT_CONTRAST, parseUserColor, rgbOf } from './validateColor'

// The custom palette lets the user pick the app's accent color (buttons, links, selected controls). The rest of the
// theme tokens are derived so the user never has to pick a matching hover, tint or text color (FR-017, A11Y-004).

const PAGE = '#F6F7FB'
const WHITE = '#FFFFFF'
const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase()

function mix(hex: string, other: string, share: number): string {
  const a = rgbOf(hex)
  const b = rgbOf(other)
  const channel = (x: number, y: number) => x * share + y * (1 - share)
  return `#${toHex(channel(a.r, b.r))}${toHex(channel(a.g, b.g))}${toHex(channel(a.b, b.b))}`
}

export interface AccentTokens {
  accent: string
  accentHover: string
  accentSoft: string
  onAccent: string
}

const DARK_PAGE = '#14151F'
const DARK_CARD = '#1E2030'

/**
 * Light mode: the accent is used as button fill, link text and selected-control text on the page and on its own tint,
 * so it is darkened just enough to reach ≥4.5:1 on all of them (a light pick becomes a deeper shade of the same hue);
 * button text is black or white, whichever reads better. Hover is darker still, the tint is the accent washed into white.
 * Dark mode (FR-024): the accent is lightened just enough to read on dark surfaces and on its own tint, buttons use dark
 * text, hover is lighter, and the tint is the accent mixed into the dark card. The saved accent is never changed.
 */
export function deriveAccentTokens(hex: string, scheme: 'light' | 'dark' = 'light'): AccentTokens {
  if (scheme === 'light') {
    let accent = hex
    for (let dark = 0; dark <= 100; dark += 5) {
      accent = mix('#000000', hex, dark / 100)
      const soft = mix(accent, WHITE, 0.1)
      if (contrastRatio(accent, WHITE) >= MIN_TEXT_CONTRAST && contrastRatio(accent, PAGE) >= MIN_TEXT_CONTRAST && contrastRatio(accent, soft) >= MIN_TEXT_CONTRAST) break
    }
    const onAccent = readableTextColor(accent)
    return { accent, accentHover: mix(accent, '#000000', 0.8), accentSoft: mix(accent, WHITE, 0.1), onAccent }
  }
  let accent = hex
  for (let lift = 0; lift <= 100; lift += 5) {
    accent = mix(WHITE, hex, lift / 100)
    const soft = mix(accent, DARK_CARD, 0.18)
    if (contrastRatio(accent, DARK_PAGE) >= MIN_TEXT_CONTRAST && contrastRatio(accent, DARK_CARD) >= MIN_TEXT_CONTRAST && contrastRatio(accent, soft) >= MIN_TEXT_CONTRAST) break
  }
  return { accent, accentHover: mix(WHITE, accent, 0.2), accentSoft: mix(accent, DARK_CARD, 0.18), onAccent: DARK_PAGE }
}
export interface AccentCheck {
  ok: boolean
  message: string | null
  /** "Readable · 6.2:1" or "Contrast 3.1:1, needs 4.5:1", given as text so the reason never depends on color. */
  detail: string
}

/**
 * Measured on the derived light tokens (WCAG 1.4.3): button text on the accent and on its hover, and the accent as text
 * on white, the page and its own tint all need ≥4.5:1. A light accent is accepted and shown deeper where it is text.
 */
export function accentProblems(hex: string): AccentCheck {
  const t = deriveAccentTokens(hex)
  const lowest = Math.min(
    contrastRatio(t.accent, WHITE),
    contrastRatio(t.accent, PAGE),
    contrastRatio(t.accent, t.accentSoft),
    contrastRatio(t.onAccent, t.accent),
    contrastRatio(t.onAccent, t.accentHover),
  )
  const shown = Math.floor(lowest * 10) / 10
  const ok = lowest >= MIN_TEXT_CONTRAST
  const adjusted = t.accent !== hex.toUpperCase()
  return {
    ok,
    message: ok ? null : 'This color cannot be made readable for buttons and links. Choose another color.',
    detail: ok ? `Readable · ${shown.toFixed(1)}:1${adjusted ? ' · buttons and links use a deeper shade' : ''}` : `Contrast ${shown.toFixed(1)}:1, needs ${MIN_TEXT_CONTRAST.toFixed(1)}:1`,
  }
}
/** Normalized #RRGGBB for a safe accent, else null. */
export function parseAccent(input: string): string | null {
  const hex = parseUserColor(input)
  return hex && accentProblems(hex).ok ? hex : null
}
