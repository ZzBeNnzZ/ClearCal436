export interface Rgb {
  r: number
  g: number
  b: number
}

/** Parse #RGB, #RRGGBB or rgb(r, g, b). Returns null for anything else. */
export function parseColor(input: string): Rgb | null {
  const value = input.trim()
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value)
  if (short) {
    const [, r = '', g = '', b = ''] = short
    return { r: parseInt(r + r, 16), g: parseInt(g + g, 16), b: parseInt(b + b, 16) }
  }
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value)
  if (long) {
    const [, r = '', g = '', b = ''] = long
    return { r: parseInt(r, 16), g: parseInt(g, 16), b: parseInt(b, 16) }
  }
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value)
  if (rgb) {
    const channels = rgb.slice(1, 4).map(Number)
    if (channels.some((c) => c > 255)) return null
    const [r = 0, g = 0, b = 0] = channels
    return { r, g, b }
  }
  return null
}

function relativeLuminance({ r, g, b }: Rgb): number {
  const linear = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

function mustParse(color: string): Rgb {
  const rgb = parseColor(color)
  if (!rgb) throw new Error(`Invalid color "${color}"`)
  return rgb
}

/** WCAG 2.x contrast ratio, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(mustParse(a))
  const lb = relativeLuminance(mustParse(b))
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

/** Pick black or white text, whichever contrasts more with `background`. */
export function readableTextColor(background: string): '#000000' | '#FFFFFF' {
  return contrastRatio('#000000', background) >= contrastRatio('#FFFFFF', background) ? '#000000' : '#FFFFFF'
}

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase()
/** `#RRGGBB`, upper case. */
export function toHex({ r, g, b }: Rgb): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`
}
/** Any accepted color notation as `#RRGGBB`, or null. */
export function normalizeColor(input: string): string | null {
  const rgb = parseColor(input)
  return rgb ? toHex(rgb) : null
}

// ---- Color vision deficiency simulation (Machado et al. 2009, full severity, linear RGB) ----
export type VisionType = 'protanopia' | 'deuteranopia' | 'tritanopia'
const CVD: Record<VisionType, readonly (readonly [number, number, number])[]> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
}
const toLinear = (c: number) => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** CIE Lab (D65) of a color, optionally as seen with a color vision deficiency. */
export function toLab(color: string, vision?: VisionType): [number, number, number] {
  const rgb = mustParse(color)
  let lin: [number, number, number] = [toLinear(rgb.r), toLinear(rgb.g), toLinear(rgb.b)]
  if (vision) {
    const m = CVD[vision]
    lin = m.map((row) => clamp01(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])) as [number, number, number]
  }
  const [r, g, b] = lin
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

/** CIE76 color difference. Around 10 is easy to tell apart side by side; 20 or more is clearly different. */
export function colorDifference(a: string, b: string, vision?: VisionType): number {
  const [l1, a1, b1] = toLab(a, vision)
  const [l2, a2, b2] = toLab(b, vision)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}
