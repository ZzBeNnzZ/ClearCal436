import { findBlockConflicts, type BlockConflict } from '../core/scheduling/conflicts'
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

/** Future task blocks that new commitments now overlap; recomputed from the canonical snapshot. */
export function selectBlockConflicts(s: AppSnapshot, now: Date): BlockConflict[] {
  return findBlockConflicts(s, now)
}
