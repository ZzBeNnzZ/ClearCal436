import { timeWindowSchema } from '../model/schemas'
import type { Density, Preferences, TimeWindow, WeekStart } from '../model/types'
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
