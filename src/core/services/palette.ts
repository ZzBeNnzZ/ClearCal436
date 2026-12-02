import type { ValidationIssue } from '../model/schemas'
import type { Id } from '../model/types'
import { paletteById, type PaletteId } from '../palette/presets'
import { accentProblems } from '../palette/accent'
import { colorProblems, parseUserColor } from '../palette/validateColor'
import type { Preferences } from '../model/types'
import type { SnapshotCommand } from './command'
import { err, ok } from './result'

// Category.color is the single color source (ADR-006); these commands are the only way it changes.

/** Preferences for a preset or custom palette; the custom accent only lives with the custom palette. */
function withPalette(p: Preferences, paletteId: string, customAccent?: string): Preferences {
  const rest = { ...p }
  delete rest.customAccent
  return customAccent ? { ...rest, paletteId, customAccent } : { ...rest, paletteId }
}

/** Rewrites the seven default categories; user-created categories keep their colors. The whole app's theme follows paletteId. */
export function applyPalette(id: PaletteId): SnapshotCommand {
  return (s) => {
    const palette = paletteById(id)
    if (!palette) return err([{ path: 'paletteId', message: 'Unknown palette' }])
    const colors: Record<string, string> = palette.colors
    return ok({
      ...s,
      categories: s.categories.map((c) => (colors[c.id] ? { ...c, color: colors[c.id] as string } : c)),
      preferences: withPalette(s.preferences, id),
    })
  }
}

/**
 * Save the custom palette (FR-017): category colors and optionally the app accent. Every color must pass the contrast
 * check; nothing changes if any fails.
 */
export function setCategoryColors(changes: Record<Id, string>, paletteId: PaletteId | 'custom' = 'custom', accent?: string): SnapshotCommand {
  return (s) => {
    const issues: ValidationIssue[] = []
    const accentHex = accent === undefined ? undefined : parseUserColor(accent)
    if (accent !== undefined) {
      if (!accentHex) issues.push({ path: 'accent', message: 'Enter a color as #RRGGBB or three numbers from 0 to 255' })
      else if (!accentProblems(accentHex).ok) issues.push({ path: 'accent', message: accentProblems(accentHex).message ?? '' })
    }
    const normalized: Record<Id, string> = {}
    for (const [id, input] of Object.entries(changes)) {
      if (!s.categories.some((c) => c.id === id)) {
        issues.push({ path: id, message: 'This category no longer exists' })
        continue
      }
      const hex = parseUserColor(input)
      if (!hex) issues.push({ path: id, message: 'Enter a color as #RRGGBB or three numbers from 0 to 255' })
      else if (!colorProblems(hex).ok) issues.push({ path: id, message: colorProblems(hex).message ?? '' })
      else normalized[id] = hex
    }
    if (issues.length > 0) return err(issues)
    return ok({
      ...s,
      categories: s.categories.map((c) => (normalized[c.id] ? { ...c, color: normalized[c.id] as string } : c)),
      preferences: withPalette(s.preferences, paletteId, paletteId === 'custom' ? (accentHex ?? s.preferences.customAccent) : undefined),
    })
  }
}

export function addCategory(name: string, icon: string, color: string, id: Id): SnapshotCommand {
  return (s) => {
    const trimmed = name.trim()
    const issues: ValidationIssue[] = []
    if (!trimmed) issues.push({ path: 'name', message: 'Enter a category name' })
    else if (s.categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) issues.push({ path: 'name', message: 'A category with this name already exists' })
    const hex = parseUserColor(color)
    if (!hex) issues.push({ path: 'color', message: 'Enter a color as #RRGGBB or three numbers from 0 to 255' })
    else if (!colorProblems(hex).ok) issues.push({ path: 'color', message: colorProblems(hex).message ?? '' })
    if (s.categories.some((c) => c.id === id)) issues.push({ path: 'id', message: 'This category already exists' })
    if (issues.length > 0 || !hex) return err(issues)
    return ok({ ...s, categories: [...s.categories, { id, name: trimmed, icon, color: hex }] })
  }
}
