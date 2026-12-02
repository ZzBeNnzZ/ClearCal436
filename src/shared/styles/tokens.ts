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
/** Full dark theme. Category colors for dark come from core/appearance/palettes.ts. */
export const DARK_TOKENS: ThemeTokens = {
  surfacePage: '#12131C',
  surfaceCard: '#1B1D2B',
  surfaceMuted: '#262939',
  textPrimary: '#ECEDF4',
  textMuted: '#B7BBCF',
  accent: '#A99BF5',
  accentHover: '#BFB4F8',
  accentSoft: '#2D2954',
  onAccent: '#12112A',
  border: '#363A52',
  borderControl: '#8A90AB',
  focusRing: '#8CB4FF',
  danger: '#FF8F85',
  success: '#6FD39A',
}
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
