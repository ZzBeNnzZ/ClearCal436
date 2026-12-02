import { PRIORITIES, SCHEMA_VERSION, type AppSnapshot, type Category, type Preferences } from './types'

// Starting catalog from SPEC §5.1. Colors are user-editable later (Category.color is the single source).
export const DEFAULT_CATEGORIES: readonly Category[] = [
  { id: 'cat-class', name: 'Class', icon: 'BookOpen', color: '#2563A9' },
  { id: 'cat-homework', name: 'Homework', icon: 'FileText', color: '#087F5B' },
  { id: 'cat-meetings', name: 'Meetings', icon: 'Users', color: '#7048B5' },
  { id: 'cat-personal', name: 'Personal', icon: 'User', color: '#B45309' },
  { id: 'cat-exercise', name: 'Exercise', icon: 'Dumbbell', color: '#A16207' },
  { id: 'cat-work', name: 'Work', icon: 'Briefcase', color: '#526078' },
  { id: 'cat-other', name: 'Other', icon: 'Calendar', color: '#6B7280' },
]

export function DEFAULT_PREFERENCES(timeZone: string): Preferences {
  return {
    density: 'minimal',
    highContrast: false,
    colorScheme: 'light',
    reduceMotion: false,
    paletteId: 'default',
    visibleCalendarIds: [],
    visiblePriorities: [...PRIORITIES],
    visibleWeekKeys: [],
    // SPEC §10.1: any day, 7:00 AM until midnight.
    schedulingWindows: [{ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '07:00', endTime: '24:00' }],
    timeZone,
    weekStartsOn: 0,
    focusMode: false,
    viewOptionsExpanded: true,
    calendarsExpanded: true,
  }
}

export function createEmptySnapshot(timeZone: string): AppSnapshot {
  return {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    calendars: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    fixedEvents: [],
    recurrenceExceptions: [],
    flexibleTasks: [],
    taskBlocks: [],
    preferences: DEFAULT_PREFERENCES(timeZone),
  }
}
