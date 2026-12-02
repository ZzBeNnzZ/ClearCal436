import { useLayoutEffect } from 'react'
import { appearanceOf, schemeOf } from '../core/appearance/palettes'
import { useAppStore } from '../state/hooks'

/**
 * Applies the saved appearance to <html> as data attributes that the design tokens key on (ADR-048):
 * `data-scheme` (light or dark surfaces), `data-appearance` and `data-contrast="high"`.
 */
export function AppearanceApplier() {
  const { snapshot } = useAppStore()
  const preferences = snapshot?.preferences
  const appearance = preferences ? appearanceOf(preferences) : 'light'
  const scheme = preferences ? schemeOf(preferences) : 'light'
  const highContrast = preferences?.highContrast ?? false
  // Before paint, so content never appears in the wrong theme or animates into it.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.appearance = appearance
    root.dataset.scheme = scheme
    if (highContrast) root.dataset.contrast = 'high'
    else delete root.dataset.contrast
  }, [appearance, scheme, highContrast])
  return null
}
