import { effectiveCategories } from '../core/appearance/palettes'
import type { AppSnapshot, Calendar, Category, Id, Preferences } from '../core/model/types'

export function selectCalendars(s: AppSnapshot): Calendar[] {
  return s.calendars
}

export function selectCategoryById(s: AppSnapshot, id: Id): Category | undefined {
  return effectiveCategories(s).find((c) => c.id === id)
}

export function selectPreferences(s: AppSnapshot): Preferences {
  return s.preferences
}

/** The View options panel is expanded unless the user collapsed it (missing means expanded for older saved data). */
export function selectViewOptionsExpanded(s: AppSnapshot): boolean {
  return s.preferences.viewOptionsExpanded ?? true
}

/** The "My calendars" section is expanded unless the user collapsed it (missing means expanded for older saved data). */
export function selectCalendarsExpanded(s: AppSnapshot): boolean {
  return s.preferences.calendarsExpanded ?? true
}
