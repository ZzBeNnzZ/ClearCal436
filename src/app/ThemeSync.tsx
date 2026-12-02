import { useEffect } from 'react'
import { useAppStore } from '../state/hooks'

/**
 * Mirrors the high contrast preference onto <html data-theme> so every page, dialog and the toast region use it
 * (FR-018). Before a workspace exists there is no preference, so the default theme is used.
 */
export function ThemeSync() {
  const highContrast = useAppStore().snapshot?.preferences.highContrast
  useEffect(() => {
    const root = document.documentElement
    if (highContrast) root.dataset.theme = 'high-contrast'
    else delete root.dataset.theme
  }, [highContrast])
  return null
}
