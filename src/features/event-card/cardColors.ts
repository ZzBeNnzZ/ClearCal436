import type { CSSProperties } from 'react'
import { readableTextColor } from '../../core/palette/contrast'
import { inkFor } from '../../core/palette/validateColor'
import { categoryInk } from '../../shared/styles/categoryInk'

/**
 * Solid category-colored card (index.css `.event-card`). The background is the category color as drawn in the current
 * scheme (`categoryInk`: the saved color in light, lifted with white in dark). The text color is picked with the
 * contrast utility for light cards; on lifted dark cards it is always black, because every channel of the lifted
 * color is at least 55% white (≥6:1 with black). High contrast replaces both with the page tokens (FR-018).
 */
export function cardColorStyle(hex: string): CSSProperties {
  return {
    '--card-bg': categoryInk(hex),
    '--card-ink': categoryMark(hex),
    '--card-fg-light': readableTextColor(hex),
  } as CSSProperties
}

/**
 * A category color for icons, swatches and stripes on page surfaces: darkened when needed for ≥3:1 on light surfaces
 * (`inkFor`), lifted in dark mode (`categoryInk`). Card fills use the color itself (`cardColorStyle`).
 */
export function categoryMark(hex: string): string {
  return categoryInk(inkFor(hex))
}
