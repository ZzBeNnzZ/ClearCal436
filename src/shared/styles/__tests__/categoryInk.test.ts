import { categoryInk, categoryTint } from '../categoryInk'

describe('FR-024 category ink', () => {
  it('mixes white by the --cat-lift variable, which is 0% in light mode', () => {
    expect(categoryInk('#087F5B')).toBe('color-mix(in srgb, #087F5B, white var(--cat-lift, 0%))')
  })

  it('tints into the card surface so it works on light and dark cards', () => {
    expect(categoryTint('#087F5B', 12)).toBe('color-mix(in srgb, color-mix(in srgb, #087F5B, white var(--cat-lift, 0%)) 12%, var(--surface-card))')
  })
})
