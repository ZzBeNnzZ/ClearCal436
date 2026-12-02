import { timeWindowSchema } from '../model/schemas'
import type { AppSnapshot, Density, Preferences, TimeWindow, WeekStart } from '../model/types'
import type { SnapshotCommand } from './command'
import { err, ok } from './result'

function updatePreferences(patch: Partial<Preferences>): SnapshotCommand {
  return (current) => ok({ ...current, preferences: { ...current.preferences, ...patch } })
}

export function setDensity(density: Density): SnapshotCommand {
  return updatePreferences({ density })
}

export function setWeekStartsOn(weekStartsOn: WeekStart): SnapshotCommand {
  return updatePreferences({ weekStartsOn })
}

/** Relative paths identify the editable row and field in both window editors. */
export function validateWindows(windows: TimeWindow[]): Record<string, string> {
  if (windows.length === 0) return { windows: 'Add at least one time window' }
  const errors: Record<string, string> = {}
  windows.forEach((window, index) => {
    const parsed = timeWindowSchema.safeParse(window)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = `${index}.${String(issue.path[0])}`
        errors[key] ??= issue.message
      }
    }
  })
  return errors
}

export function setSchedulingWindows(windows: TimeWindow[]): SnapshotCommand {
  return (current) => {
    const errors = Object.entries(validateWindows(windows))
    if (errors.length) return err(errors.map(([path, message]) => ({ path, message })))
    return updatePreferences({ schedulingWindows: windows })(current)
  }
}

export function setViewOptionsExpanded(expanded: boolean): SnapshotCommand {
  return updatePreferences({ viewOptionsExpanded: expanded })
}

/**
 * Display-only preferences change how things look, never what is stored. Commits that change only these keys
 * do not enter undo history (see `run(command, { undoable: false })`). Add future display preferences here.
 */
export interface DisplayChanges {
  density?: Density
  viewOptionsExpanded?: boolean
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => key in b && sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

/**
 * The display preferences that differ between two snapshots, or null when anything else changed too.
 * Commands share untouched references, so the deep comparison stays cheap in the common case.
 */
export function displayPreferenceChanges(before: AppSnapshot, after: AppSnapshot): DisplayChanges | null {
  const { density: beforeDensity, viewOptionsExpanded: beforeExpanded, ...beforeRest } = before.preferences
  const { density: afterDensity, viewOptionsExpanded: afterExpanded, ...afterRest } = after.preferences
  if (!sameValue({ ...before, preferences: beforeRest }, { ...after, preferences: afterRest })) return null
  const changes: DisplayChanges = {}
  if (beforeDensity !== afterDensity) changes.density = afterDensity
  if (beforeExpanded !== afterExpanded && afterExpanded !== undefined) changes.viewOptionsExpanded = afterExpanded
  return changes
}

/** Copy display preferences onto a snapshot (used so Undo restores data but keeps the user's current view). */
export function applyDisplayChanges(snapshot: AppSnapshot, changes: DisplayChanges): AppSnapshot {
  if (Object.keys(changes).length === 0) return snapshot
  return { ...snapshot, preferences: { ...snapshot.preferences, ...changes } }
}
