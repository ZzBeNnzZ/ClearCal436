import type { Density, Preferences, WeekStart } from '../model/types'
import type { SnapshotCommand } from './command'
import { ok } from './result'

function updatePreferences(patch: Partial<Preferences>): SnapshotCommand {
  return (current) => ok({ ...current, preferences: { ...current.preferences, ...patch } })
}

export function setDensity(density: Density): SnapshotCommand {
  return updatePreferences({ density })
}

export function setWeekStartsOn(weekStartsOn: WeekStart): SnapshotCommand {
  return updatePreferences({ weekStartsOn })
}
