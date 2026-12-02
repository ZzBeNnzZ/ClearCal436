import { timeWindowSchema } from '../model/schemas'
import { PRIORITIES, type AppSnapshot, type ColorScheme, type Density, type Id, type Preferences, type Priority, type TimeWindow, type WeekStart } from '../model/types'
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

export function setViewOptionsExpanded(expanded: boolean): SnapshotCommand {
  return updatePreferences({ viewOptionsExpanded: expanded })
}

export function setCalendarsExpanded(expanded: boolean): SnapshotCommand {
  return updatePreferences({ calendarsExpanded: expanded })
}

/**
 * Display-only preferences change how things look, never what is stored. Commits that change only these never
 * enter undo history (see `run(command, { undoable: false })`). Add future display preferences here.
 *
 * Calendar visibility is recorded per calendar, not as a list: when Undo restores or removes calendars, only the
 * calendars the user actually toggled are overridden, and every other calendar keeps the visibility it had.
 */
export interface DisplayChanges {
  density?: Density
  viewOptionsExpanded?: boolean
  calendarsExpanded?: boolean
  highContrast?: boolean
  colorScheme?: ColorScheme
  reduceMotion?: boolean
  calendarVisibility?: Record<Id, boolean>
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
 * The display preferences that differ between two snapshots, or null when anything else changed too
 * (creating or deleting a calendar changes `calendars`, so it is never display-only).
 * Commands share untouched references, so the deep comparison stays cheap in the common case.
 */
export function displayPreferenceChanges(before: AppSnapshot, after: AppSnapshot): DisplayChanges | null {
  const { density: d0, viewOptionsExpanded: v0, calendarsExpanded: c0, visibleCalendarIds: ids0, highContrast: h0, colorScheme: s0, reduceMotion: m0, ...rest0 } = before.preferences
  const { density: d1, viewOptionsExpanded: v1, calendarsExpanded: c1, visibleCalendarIds: ids1, highContrast: h1, colorScheme: s1, reduceMotion: m1, ...rest1 } = after.preferences
  if (!sameValue({ ...before, preferences: rest0 }, { ...after, preferences: rest1 })) return null
  const changes: DisplayChanges = {}
  if (d0 !== d1) changes.density = d1
  if (v0 !== v1 && v1 !== undefined) changes.viewOptionsExpanded = v1
  if (c0 !== c1 && c1 !== undefined) changes.calendarsExpanded = c1
  if (h0 !== h1) changes.highContrast = h1
  if (s0 !== s1 && s1 !== undefined) changes.colorScheme = s1
  if (m0 !== m1 && m1 !== undefined) changes.reduceMotion = m1
  if (ids0 !== ids1) {
    const was = new Set(ids0)
    const now = new Set(ids1)
    const visibility: Record<Id, boolean> = {}
    for (const calendar of after.calendars) {
      if (was.has(calendar.id) !== now.has(calendar.id)) visibility[calendar.id] = now.has(calendar.id)
    }
    if (Object.keys(visibility).length > 0) changes.calendarVisibility = visibility
  }
  return changes
}

/** Later display changes win; per-calendar visibility merges key by key. */
export function mergeDisplayChanges(earlier: DisplayChanges, later: DisplayChanges): DisplayChanges {
  const merged: DisplayChanges = { ...earlier, ...later }
  if (earlier.calendarVisibility || later.calendarVisibility) {
    merged.calendarVisibility = { ...earlier.calendarVisibility, ...later.calendarVisibility }
  }
  return merged
}

/** Copy display preferences onto a snapshot (used so Undo restores data but keeps the user's current view). */
export function applyDisplayChanges(snapshot: AppSnapshot, changes: DisplayChanges): AppSnapshot {
  const { calendarVisibility, ...simple } = changes
  let visibleCalendarIds = snapshot.preferences.visibleCalendarIds
  if (calendarVisibility) {
    const existing = new Set(snapshot.calendars.map((c) => c.id))
    const overrides = Object.entries(calendarVisibility).filter(([id]) => existing.has(id))
    if (overrides.length > 0) {
      const next = new Set(visibleCalendarIds)
      for (const [id, visible] of overrides) {
        if (visible) next.add(id)
        else next.delete(id)
      }
      visibleCalendarIds = [...next]
    }
  }
  const idsChanged = visibleCalendarIds !== snapshot.preferences.visibleCalendarIds
  if (Object.keys(simple).length === 0 && !idsChanged) return snapshot
  return { ...snapshot, preferences: { ...snapshot.preferences, ...simple, ...(idsChanged && { visibleCalendarIds }) } }
}
