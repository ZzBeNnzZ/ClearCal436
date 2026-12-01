import type { AppSnapshot, Calendar, Category, Id, Preferences } from '../core/model/types'

export function selectCalendars(s: AppSnapshot): Calendar[] {
  return s.calendars
}

export function selectCategoryById(s: AppSnapshot, id: Id): Category | undefined {
  return s.categories.find((c) => c.id === id)
}

export function selectPreferences(s: AppSnapshot): Preferences {
  return s.preferences
}
