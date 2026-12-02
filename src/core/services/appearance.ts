import { checkCustomColor, customBase } from '../appearance/palettes'
import type { Appearance, CustomPalette, Id, Preferences, Scheme } from '../model/types'
import type { SnapshotCommand } from './command'
import { err, ok } from './result'

/** Appearance changes are display-only preferences (ADR-048): they only ever touch `Preferences`. */
function updatePreferences(patch: (p: Preferences) => Partial<Preferences>): SnapshotCommand {
  return (current) => ok({ ...current, preferences: { ...current.preferences, ...patch(current.preferences) } })
}

export const setAppearance = (appearance: Appearance): SnapshotCommand => updatePreferences(() => ({ appearance }))
export const setHighContrast = (highContrast: boolean): SnapshotCommand => updatePreferences(() => ({ highContrast }))

/** Switching the base keeps every stored color; colors unreadable on the new base are simply not used until fixed. */
export const setCustomBase = (base: Scheme): SnapshotCommand => updatePreferences((p) => ({ customPalette: { base, colors: { ...p.customPalette?.colors } } }))

/** Validate and store one custom color (HEX or rgb(...)). A rejected color changes nothing. */
export function setCustomColor(categoryId: Id, input: string): SnapshotCommand {
  return (current) => {
    if (!current.categories.some((c) => c.id === categoryId)) return err([{ path: `color.${categoryId}`, message: 'This category no longer exists.' }])
    const checked = checkCustomColor(input, customBase(current.preferences))
    if (!checked.ok) return err([{ path: `color.${categoryId}`, message: checked.message }])
    return updatePreferences((p) => ({ customPalette: { base: customBase(p), colors: { ...p.customPalette?.colors, [categoryId]: checked.hex } } }))(current)
  }
}

export const resetCustomColor = (categoryId: Id): SnapshotCommand =>
  updatePreferences((p) => {
    const { [categoryId]: _removed, ...rest } = p.customPalette?.colors ?? {}
    return { customPalette: { base: customBase(p), colors: rest } }
  })

/** Clear every custom color; the chosen base stays. */
export const resetCustomPalette = (): SnapshotCommand => updatePreferences((p) => ({ customPalette: { base: customBase(p), colors: {} } }))

/**
 * Save a whole custom palette at once (the editor keeps edits as a draft until Save). Every color is validated against
 * the chosen base; one invalid color rejects the save and nothing changes. Unknown categories are dropped.
 */
export function saveCustomPalette(palette: CustomPalette): SnapshotCommand {
  return (current) => {
    const known = new Set(current.categories.map((c) => c.id))
    const colors: Record<Id, string> = {}
    const issues: { path: string; message: string }[] = []
    for (const [id, input] of Object.entries(palette.colors)) {
      if (!known.has(id)) continue
      const checked = checkCustomColor(input, palette.base)
      if (checked.ok) colors[id] = checked.hex
      else issues.push({ path: `color.${id}`, message: checked.message })
    }
    if (issues.length > 0) return err(issues)
    return updatePreferences(() => ({ customPalette: { base: palette.base, colors } }))(current)
  }
}
