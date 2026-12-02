import { useEffect, useRef } from 'react'
import { deriveAccentTokens } from '../core/palette/accent'
import { useMediaQuery } from '../shared/a11y/useMediaQuery'
import { useAppStore } from '../state/hooks'

const ACCENT_VARS = ['--accent', '--accent-hover', '--accent-soft', '--on-accent'] as const
const FADE_MS = 350

/**
 * Mirrors the theme preferences onto <html> so every page, dialog and the toast region use them: `data-theme` for high
 * contrast (FR-018), `data-palette` for the palette preset (FR-017), `data-scheme="dark"` for dark mode (FR-024) and
 * `data-motion="reduced"` for reduced motion (FR-025, from the setting or the device). High contrast combines with the
 * scheme (light or dark high contrast). A custom accent is written as inline variables on <html> and skipped in high contrast, which
 * always wins. Changing appearance after load fades the colors instead of snapping. Before a workspace exists there is no
 * preference, so the default light theme is used; the device's motion preference still applies.
 */
export function ThemeSync() {
  const preferences = useAppStore().snapshot?.preferences
  const deviceDark = useMediaQuery('(prefers-color-scheme: dark)')
  const deviceReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const highContrast = preferences?.highContrast
  const paletteId = preferences?.paletteId
  const customAccent = preferences?.customAccent
  const scheme = preferences?.colorScheme ?? 'light'
  // High contrast is independent of the appearance: light or dark high contrast (ADR-080).
  const dark = scheme === 'dark' || (scheme === 'system' && deviceDark)
  const reduced = Boolean(preferences?.reduceMotion) || deviceReducedMotion
  const loaded = preferences !== undefined
  const applied = useRef(false)
  const fadeTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const root = document.documentElement
    if (reduced) root.dataset.motion = 'reduced'
    else delete root.dataset.motion
  }, [reduced])

  useEffect(() => {
    const root = document.documentElement
    // The first theme applied after load is not a change, so it does not fade.
    if (loaded && applied.current) {
      root.classList.add('theme-fading')
      window.clearTimeout(fadeTimer.current)
      fadeTimer.current = window.setTimeout(() => { root.classList.remove('theme-fading') }, FADE_MS)
    }
    if (loaded) applied.current = true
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
  }, [loaded, highContrast, dark, paletteId, customAccent])
  return null
}
