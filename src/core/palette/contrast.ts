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
