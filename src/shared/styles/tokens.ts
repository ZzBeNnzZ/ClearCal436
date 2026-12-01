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
