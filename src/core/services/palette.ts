import type { ValidationIssue } from '../model/schemas'
import type { Id } from '../model/types'
import { paletteById, type PaletteId } from '../palette/presets'
import { colorProblems, parseUserColor } from '../palette/validateColor'
import type { SnapshotCommand } from './command'
import { err, ok } from './result'

// Category.color is the single color source (ADR-006); these commands are the only way it changes.

/** Rewrites the seven default categories; user-created categories keep their colors. */
export function applyPalette(id: PaletteId): SnapshotCommand {
  return (s) => {
    const palette = paletteById(id)
    if (!palette) return err([{ path: 'paletteId', message: 'Unknown palette' }])
    const colors: Record<string, string> = palette.colors
    return ok({
      ...s,
      categories: s.categories.map((c) => (colors[c.id] ? { ...c, color: colors[c.id] as string } : c)),
      preferences: { ...s.preferences, paletteId: id },
    })
  }
}

/** Save edited colors (FR-017). Every color must pass the contrast check; nothing changes if any fails. */
export function setCategoryColors(changes: Record<Id, string>, paletteId: PaletteId | 'custom' = 'custom'): SnapshotCommand {
  return (s) => {
    const issues: ValidationIssue[] = []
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
      preferences: { ...s.preferences, paletteId },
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
