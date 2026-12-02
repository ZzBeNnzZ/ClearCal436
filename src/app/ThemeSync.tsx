import { useEffect } from 'react'
import { deriveAccentTokens } from '../core/palette/accent'
import { useMediaQuery } from '../shared/a11y/useMediaQuery'
import { useAppStore } from '../state/hooks'

const ACCENT_VARS = ['--accent', '--accent-hover', '--accent-soft', '--on-accent'] as const

/**
 * Mirrors the theme preferences onto <html> so every page, dialog and the toast region use them: `data-theme` for high
 * contrast (FR-018), `data-palette` for the palette preset (FR-017) and `data-scheme="dark"` for dark mode (FR-024).
 * High contrast is always light, so it never gets data-scheme. A custom accent is written as inline variables on
 * <html> and skipped in high contrast, which always wins. Before a workspace exists there is no preference, so the
 * default light theme is used.
 */
export function ThemeSync() {
  const preferences = useAppStore().snapshot?.preferences
  const deviceDark = useMediaQuery('(prefers-color-scheme: dark)')
  const highContrast = preferences?.highContrast
  const paletteId = preferences?.paletteId
  const customAccent = preferences?.customAccent
  const scheme = preferences?.colorScheme ?? 'light'
  const dark = !highContrast && (scheme === 'dark' || (scheme === 'system' && deviceDark))
  useEffect(() => {
    const root = document.documentElement
    if (highContrast) root.dataset.theme = 'high-contrast'
    else delete root.dataset.theme
    if (dark) root.dataset.scheme = 'dark'
    else delete root.dataset.scheme
    if (paletteId && paletteId !== 'default') root.dataset.palette = paletteId
    else delete root.dataset.palette
    const tokens = !highContrast && paletteId === 'custom' && customAccent ? deriveAccentTokens(customAccent, dark ? 'dark' : 'light') : null
    if (tokens) {
      root.style.setProperty('--accent', tokens.accent)
      root.style.setProperty('--accent-hover', tokens.accentHover)
      root.style.setProperty('--accent-soft', tokens.accentSoft)
      root.style.setProperty('--on-accent', tokens.onAccent)
    } else {
      for (const name of ACCENT_VARS) root.style.removeProperty(name)
    }
  }, [highContrast, dark, paletteId, customAccent])
  return null
}
