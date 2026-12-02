export type PaletteId = 'default' | 'colorblind' | 'muted' | 'high-contrast'
export const DEFAULT_CATEGORY_IDS = ['cat-class', 'cat-homework', 'cat-meetings', 'cat-personal', 'cat-exercise', 'cat-work', 'cat-other'] as const
export type DefaultCategoryId = (typeof DEFAULT_CATEGORY_IDS)[number]

export interface Palette {
  id: PaletteId
  name: string
  description: string
  colors: Record<DefaultCategoryId, string>
  /** Plain color words shown beside each category so a preset can be read, not just seen (A11Y-003). */
  colorNames: Record<DefaultCategoryId, string>
}

// Every value is ≥4.5:1 with white text and against the page (checked in palette.test.ts, AT-28).
// No preset is described as clinically beneficial (SPEC §1, §5.1).
export const PALETTES: readonly Palette[] = [
  {
    id: 'default', name: 'Default', description: 'The standard ClearCal colors: soft lavender page and purple buttons.',
    colors: { 'cat-class': '#2563A9', 'cat-homework': '#087F5B', 'cat-meetings': '#7048B5', 'cat-personal': '#B45309', 'cat-exercise': '#A16207', 'cat-work': '#526078', 'cat-other': '#6B7280' },
    colorNames: { 'cat-class': 'Blue', 'cat-homework': 'Green', 'cat-meetings': 'Purple', 'cat-personal': 'Orange', 'cat-exercise': 'Gold', 'cat-work': 'Slate', 'cat-other': 'Gray' },
  },
  {
    id: 'colorblind', name: 'Colorblind-friendly',
    description: 'Hues chosen to stay distinguishable for common color-vision differences. Blue buttons, an orange focus outline, and icons and names on every category.',
    colors: { 'cat-class': '#0F5FA6', 'cat-homework': '#A14A00', 'cat-meetings': '#8A3B8F', 'cat-personal': '#00664E', 'cat-exercise': '#6E5C00', 'cat-work': '#3B4A5C', 'cat-other': '#5F6368' },
    colorNames: { 'cat-class': 'Blue', 'cat-homework': 'Burnt orange', 'cat-meetings': 'Plum', 'cat-personal': 'Teal', 'cat-exercise': 'Olive', 'cat-work': 'Dark slate', 'cat-other': 'Gray' },
  },
  {
    id: 'muted', name: 'Muted', description: 'Softer, less saturated colors and a warm gray page for a calmer look everywhere.',
    colors: { 'cat-class': '#4A6585', 'cat-homework': '#4C6E61', 'cat-meetings': '#665A80', 'cat-personal': '#80614A', 'cat-exercise': '#73683F', 'cat-work': '#5A6270', 'cat-other': '#666A72' },
    colorNames: { 'cat-class': 'Steel blue', 'cat-homework': 'Sage green', 'cat-meetings': 'Dusty purple', 'cat-personal': 'Clay brown', 'cat-exercise': 'Khaki', 'cat-work': 'Slate gray', 'cat-other': 'Gray' },
  },
  {
    id: 'high-contrast', name: 'High contrast', description: 'Very dark colors, white page and dark navy buttons. For the strongest contrast everywhere, also turn on the High contrast switch.',
    colors: { 'cat-class': '#003A8C', 'cat-homework': '#00502F', 'cat-meetings': '#4B0F82', 'cat-personal': '#7A2E00', 'cat-exercise': '#5C4A00', 'cat-work': '#1F2937', 'cat-other': '#333333' },
    colorNames: { 'cat-class': 'Navy', 'cat-homework': 'Forest green', 'cat-meetings': 'Deep purple', 'cat-personal': 'Rust', 'cat-exercise': 'Dark olive', 'cat-work': 'Charcoal', 'cat-other': 'Dark gray' },
  },
]

export function paletteById(id: string): Palette | undefined {
  return PALETTES.find((p) => p.id === id)
}
