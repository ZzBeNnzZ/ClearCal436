export type PaletteId = 'default' | 'colorblind' | 'muted' | 'high-contrast'
export const DEFAULT_CATEGORY_IDS = ['cat-class', 'cat-homework', 'cat-meetings', 'cat-personal', 'cat-exercise', 'cat-work', 'cat-other'] as const
export type DefaultCategoryId = (typeof DEFAULT_CATEGORY_IDS)[number]

export interface Palette {
  id: PaletteId
  name: string
  description: string
  colors: Record<DefaultCategoryId, string>
}

// Every value is ≥4.5:1 with white text and against the page (checked in palette.test.ts, AT-28).
// No preset is described as clinically beneficial (SPEC §1, §5.1).
export const PALETTES: readonly Palette[] = [
  {
    id: 'default', name: 'Default', description: 'The standard ClearCal colors.',
    colors: { 'cat-class': '#2563A9', 'cat-homework': '#087F5B', 'cat-meetings': '#7048B5', 'cat-personal': '#B45309', 'cat-exercise': '#A16207', 'cat-work': '#526078', 'cat-other': '#6B7280' },
  },
  {
    id: 'colorblind', name: 'Colorblind-friendly',
    description: 'Hues chosen to stay distinguishable for common color-vision differences. Icons and names always show the category too.',
    colors: { 'cat-class': '#0F5FA6', 'cat-homework': '#A14A00', 'cat-meetings': '#8A3B8F', 'cat-personal': '#00664E', 'cat-exercise': '#6E5C00', 'cat-work': '#3B4A5C', 'cat-other': '#5F6368' },
  },
  {
    id: 'muted', name: 'Muted', description: 'Softer, less saturated colors for a calmer page.',
    colors: { 'cat-class': '#4A6585', 'cat-homework': '#4C6E61', 'cat-meetings': '#665A80', 'cat-personal': '#80614A', 'cat-exercise': '#73683F', 'cat-work': '#5A6270', 'cat-other': '#666A72' },
  },
  {
    id: 'high-contrast', name: 'High contrast', description: 'Very dark colors with the strongest contrast.',
    colors: { 'cat-class': '#003A8C', 'cat-homework': '#00502F', 'cat-meetings': '#4B0F82', 'cat-personal': '#7A2E00', 'cat-exercise': '#5C4A00', 'cat-work': '#1F2937', 'cat-other': '#333333' },
  },
]

export function paletteById(id: string): Palette | undefined {
  return PALETTES.find((p) => p.id === id)
}
