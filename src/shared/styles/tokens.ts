// TS mirror of tokens.css so tests can verify contrast. tokens.test.ts fails if the two drift apart.

export const TOKEN_CSS_NAMES = {
  surfacePage: '--surface-page',
  surfaceCard: '--surface-card',
  surfaceMuted: '--surface-muted',
  textPrimary: '--text-primary',
  textMuted: '--text-muted',
  accent: '--accent',
  accentHover: '--accent-hover',
  accentSoft: '--accent-soft',
  onAccent: '--on-accent',
  border: '--border',
  borderControl: '--border-control',
  focusRing: '--focus-ring',
  danger: '--danger',
  success: '--success',
} as const

export type ThemeTokens = Record<keyof typeof TOKEN_CSS_NAMES, string>

/** "Lavender Calm" (SPEC §5.1, ADR-016). */
export const LIGHT_TOKENS: ThemeTokens = {
  surfacePage: '#F6F7FB',
  surfaceCard: '#FFFFFF',
  surfaceMuted: '#EEF0F6',
  textPrimary: '#242437',
  textMuted: '#52566A',
  accent: '#5B46C5',
  accentHover: '#4A37A8',
  accentSoft: '#ECE9FA',
  onAccent: '#FFFFFF',
  border: '#D5D8E1',
  borderControl: '#80859A',
  focusRing: '#1748AB',
  danger: '#B42318',
  success: '#137333',
}

export const HIGH_CONTRAST_TOKENS: ThemeTokens = {
  surfacePage: '#FFFFFF',
  surfaceCard: '#FFFFFF',
  surfaceMuted: '#FFFFFF',
  textPrimary: '#000000',
  textMuted: '#1A1A1A',
  accent: '#2A1680',
  accentHover: '#1A0D5C',
  accentSoft: '#FFFFFF',
  onAccent: '#FFFFFF',
  border: '#000000',
  borderControl: '#000000',
  focusRing: '#0000EE',
  danger: '#8A0000',
  success: '#00560F',
}

/**
 * App-wide colors of each non-default palette preset (FR-017). tokens.css has one `[data-palette]` block per id and
 * tokens.test.ts keeps them in sync. The default palette is LIGHT_TOKENS. Cards stay white in every palette, so the
 * category tints and the category-color checks hold everywhere.
 */
export const PALETTE_TOKENS = {
  'colorblind': {
    surfacePage: '#F7F8FA',
    surfaceCard: '#FFFFFF',
    surfaceMuted: '#ECEFF3',
    textPrimary: '#1F2430',
    textMuted: '#4A5160',
    accent: '#0F5FA6',
    accentHover: '#0B4A83',
    accentSoft: '#E3EEF8',
    onAccent: '#FFFFFF',
    border: '#D3D8E0',
    borderControl: '#6F7785',
    focusRing: '#A14A00',
    danger: '#A8281C',
    success: '#00664E',
  },
  'muted': {
    surfacePage: '#F5F4F1',
    surfaceCard: '#FFFFFF',
    surfaceMuted: '#EBEAE5',
    textPrimary: '#2D2F36',
    textMuted: '#555964',
    accent: '#4A6585',
    accentHover: '#3B5270',
    accentSoft: '#E7ECF1',
    onAccent: '#FFFFFF',
    border: '#D9D8D2',
    borderControl: '#7B7F86',
    focusRing: '#2F5D8A',
    danger: '#A8332A',
    success: '#2F6B4A',
  },
  'high-contrast': {
    surfacePage: '#FFFFFF',
    surfaceCard: '#FFFFFF',
    surfaceMuted: '#F0F0F0',
    textPrimary: '#000000',
    textMuted: '#262626',
    accent: '#12326B',
    accentHover: '#0A2150',
    accentSoft: '#E8EDF7',
    onAccent: '#FFFFFF',
    border: '#8A8A8A',
    borderControl: '#404040',
    focusRing: '#0000C8',
    danger: '#8A0000',
    success: '#00560F',
  },
} as const satisfies Record<string, ThemeTokens>

export type PaletteTokenId = keyof typeof PALETTE_TOKENS

/**
 * Dark mode colors (FR-024). tokens.css has `[data-scheme='dark']` for the default palette and a
 * `[data-scheme='dark'][data-palette='…']` block for the Colorblind-friendly and Muted palettes; the High contrast preset
 * and a custom palette use the default dark set. High contrast combines with dark through DARK_HIGH_CONTRAST_TOKENS.
 */
export const DARK_TOKENS = {
  'default': {
    surfacePage: '#14151F',
    surfaceCard: '#1E2030',
    surfaceMuted: '#272A3D',
    textPrimary: '#ECEDF5',
    textMuted: '#B4B8CC',
    accent: '#A99BF2',
    accentHover: '#C0B6F6',
    accentSoft: '#2E2A55',
    onAccent: '#14151F',
    border: '#34374A',
    borderControl: '#8A8FA8',
    focusRing: '#8FB4FF',
    danger: '#FF8A80',
    success: '#6FD08C',
  },
  'colorblind': {
    surfacePage: '#12161C',
    surfaceCard: '#1C222B',
    surfaceMuted: '#252C37',
    textPrimary: '#E8ECF2',
    textMuted: '#AEB6C4',
    accent: '#6AB0F3',
    accentHover: '#8CC4F7',
    accentSoft: '#1C3550',
    onAccent: '#12161C',
    border: '#2E3642',
    borderControl: '#7F8A9B',
    focusRing: '#FFB454',
    danger: '#FF8F85',
    success: '#5FD0A8',
  },
  'muted': {
    surfacePage: '#19191B',
    surfaceCard: '#232326',
    surfaceMuted: '#2C2C30',
    textPrimary: '#E6E6E8',
    textMuted: '#B0B0B6',
    accent: '#94B3D6',
    accentHover: '#AECAE6',
    accentSoft: '#28323E',
    onAccent: '#19191B',
    border: '#36363B',
    borderControl: '#86868E',
    focusRing: '#8DB4E0',
    danger: '#F0948A',
    success: '#8CCBA0',
  },
} as const satisfies Record<string, ThemeTokens>

export type DarkTokenId = keyof typeof DARK_TOKENS

/** How much white is mixed into a category color on dark surfaces so icons and stripes stay ≥4.5:1 (see categoryInk). */
export const DARK_CATEGORY_LIFT = 55
/** Dark high contrast (FR-018 with FR-024): `[data-theme='high-contrast'][data-scheme='dark']` in tokens.css. */
export const DARK_HIGH_CONTRAST_TOKENS: ThemeTokens = {
  surfacePage: '#000000',
  surfaceCard: '#000000',
  surfaceMuted: '#000000',
  textPrimary: '#FFFFFF',
  textMuted: '#F2F2F2',
  accent: '#C4B8FF',
  accentHover: '#DAD2FF',
  accentSoft: '#000000',
  onAccent: '#000000',
  border: '#FFFFFF',
  borderControl: '#FFFFFF',
  focusRing: '#FFFF4D',
  danger: '#FFA8A0',
  success: '#8CFFB0',
}
