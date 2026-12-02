/**
 * A category color as drawn on a card, icon, swatch or stripe. In light mode --cat-lift is 0%, so this is the saved color.
 * In dark mode (FR-024) white is mixed in so even a dark saved color stays ≥4.5:1 on dark cards; the saved color is
 * never changed, so one color is valid in both schemes.
 */
export function categoryInk(hex: string): string {
  return `color-mix(in srgb, ${hex}, white var(--cat-lift, 0%))`
}

/** A faint card tint of a category color, mixed into the card surface so it works on light and dark cards. */
export function categoryTint(hex: string, percent: number): string {
  return `color-mix(in srgb, ${categoryInk(hex)} ${String(percent)}%, var(--surface-card))`
}
