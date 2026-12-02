import { timeWindowSchema } from '../model/schemas'
import { PRIORITIES, type ColorScheme, type Density, type Preferences, type Priority, type TimeWindow, type WeekStart } from '../model/types'
import { isValidLocalDate } from '../time/calendarGrid'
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

export function setVisiblePriorities(priorities: Priority[]): SnapshotCommand {
  return (current) => priorities.every((p) => PRIORITIES.includes(p))
    // Keep the canonical order so equal selections compare equal.
    ? updatePreferences({ visiblePriorities: PRIORITIES.filter((p) => priorities.includes(p)) })(current)
    : err([{ path: 'visiblePriorities', message: 'Unknown priority' }])
}

/** Week filter for the month view; keys are week-start dates. An empty list shows every week. */
export function setVisibleWeeks(weekKeys: string[]): SnapshotCommand {
  return (current) => weekKeys.every(isValidLocalDate)
    ? updatePreferences({ visibleWeekKeys: [...new Set(weekKeys)].sort() })(current)
    : err([{ path: 'visibleWeekKeys', message: 'Unknown week' }])
}

/** Show every priority, week and calendar again (FR-015 "Reset filters"). */
export function resetFilters(): SnapshotCommand {
  return (current) => updatePreferences({
    visiblePriorities: [...PRIORITIES],
    visibleWeekKeys: [],
    visibleCalendarIds: current.calendars.map((c) => c.id),
  })(current)
}

/** High contrast applies and persists immediately: a clear, user-initiated toggle (FR-018, SPEC §5.2). */
export function setHighContrast(highContrast: boolean): SnapshotCommand {
  return updatePreferences({ highContrast })
}

/** Light, dark or follow the device; applies and persists immediately (FR-024). */
export function setColorScheme(colorScheme: ColorScheme): SnapshotCommand {
  return updatePreferences({ colorScheme })
}

/** Reduce motion applies and persists immediately (FR-025). */
export function setReduceMotion(reduceMotion: boolean): SnapshotCommand {
  return updatePreferences({ reduceMotion })
}

/**
 * Focus Mode (FR-021, ADR-008): remember the current presentation, then switch to Minimal cards.
 * Entering twice keeps the first saved presentation.
 */
export function enterFocus(): SnapshotCommand {
  return (current) => {
    const p = current.preferences
    if (p.focusMode) return ok(current)
    return updatePreferences({
      focusMode: true,
      density: 'minimal',
      focusRestore: { density: p.density, visibleCalendarIds: p.visibleCalendarIds, visiblePriorities: p.visiblePriorities, visibleWeekKeys: p.visibleWeekKeys },
    })(current)
  }
}

/** Leave Focus Mode and put back the density and filters from before it (never Minimal by accident). */
export function exitFocus(): SnapshotCommand {
  return (current) => {
    const { focusRestore, ...rest } = current.preferences
    return ok({ ...current, preferences: { ...rest, ...(focusRestore ?? {}), focusMode: false } })
  }
}
