// Domain contracts from SPEC §6 (v1.2). These are not the storage format; repositories may change.

export type Id = string
/** ISO-8601 UTC instant, e.g. 2026-11-30T14:00:00.000Z */
export type ISOInstant = string
/** YYYY-MM-DD */
export type LocalDate = string
/** HH:mm, 24-hour */
export type LocalTime = string
/** HH:mm, or "24:00" meaning the next day's 00:00. Only valid as a window end. */
export type LocalEndTime = string

export type Priority = 'high' | 'medium' | 'low' | 'unlisted'
export type Density = 'minimal' | 'balanced' | 'detailed'
export type CalendarSource = 'local' | 'ics' | 'google'
/** 0 = Sunday, 1 = Monday */
export type WeekStart = 0 | 1

export const PRIORITIES: readonly Priority[] = ['high', 'medium', 'low', 'unlisted']
export const DENSITIES: readonly Density[] = ['minimal', 'balanced', 'detailed']

export interface Calendar {
  id: Id
  name: string
  /** Default category for new items in this calendar; items may override it. */
  categoryId: Id
  source: CalendarSource
  sourceCalendarId?: string
}

export interface Category {
  id: Id
  name: string
  /** Lucide icon name, e.g. "BookOpen". */
  icon: string
  /** Single source of truth for the category color (HEX). */
  color: string
}

export interface SourceRef {
  provider: 'ics' | 'google'
  externalCalendarId: string
  externalEventId: string
  recurrenceInstanceKey?: string
  importedAt: ISOInstant
}

export interface CommonItem {
  id: Id
  calendarId: Id
  categoryId: Id
  title: string
  priority: Priority
  location?: string
  description?: string
  tags: string[]
  createdAt: ISOInstant
  updatedAt: ISOInstant
}

export interface Recurrence {
  frequency: 'daily' | 'weekly'
  interval: number
  weekdays?: number[]
  untilDate?: LocalDate
  count?: number
}

export interface TimedSpan {
  allDay: false
  start: ISOInstant
  end: ISOInstant
  timeZone: string
}

export interface AllDaySpan {
  allDay: true
  startDate: LocalDate
  endDateExclusive: LocalDate
  timeZone: string
}

export interface FixedEvent extends CommonItem {
  type: 'fixed'
  span: TimedSpan | AllDaySpan
  busy: boolean
  recurrence?: Recurrence
  source?: SourceRef
}

export interface RecurrenceException {
  eventId: Id
  /** Original start ISO instant (timed) or LocalDate (all-day). */
  originalOccurrenceKey: string
  cancelled: boolean
  override?: Partial<FixedEvent>
}

export interface TimeWindow {
  daysOfWeek: number[]
  startTime: LocalTime
  endTime: LocalEndTime
  startDate?: LocalDate
  endDate?: LocalDate
}

export interface FlexibleTask extends CommonItem {
  type: 'flexible'
  durationMinutes: number
  deadline: ISOInstant
  earliestStart?: ISOInstant
  preferredWindows?: TimeWindow[]
  allowSplit: boolean
  /** Shortest allowed session when splitting, in minutes. Missing means the engine default (30). */
  minSessionMinutes?: number
  /** Longest allowed session in minutes. Missing means no maximum. */
  maxSessionMinutes?: number
  completedAt?: ISOInstant
}

export interface TaskBlock {
  id: Id
  taskId: Id
  start: ISOInstant
  end: ISOInstant
}

export interface SchedulePlan {
  taskId: Id
  blocks: { start: ISOInstant; end: ISOInstant }[]
  totalMinutes: number
  reasonCodes: string[]
  description: string
}

export interface FocusRestore {
  density: Density
  visibleCalendarIds: Id[]
  visiblePriorities: Priority[]
  visibleWeekKeys: string[]
}

export type Appearance = 'light' | 'dark' | 'colorblind' | 'custom'
export type Scheme = 'light' | 'dark'
/** The user's own category colors. Kept while another appearance is selected. Missing entries use the base preset. */
export interface CustomPalette {
  base: Scheme
  colors: Record<Id, string>
}

export interface Preferences {
  density: Density
  highContrast: boolean
  paletteId: string
  visibleCalendarIds: Id[]
  visiblePriorities: Priority[]
  /** Empty array means all weeks are visible. */
  visibleWeekKeys: string[]
  schedulingWindows: TimeWindow[]
  timeZone: string
  weekStartsOn: WeekStart
  focusMode: boolean
  focusRestore?: FocusRestore
  /** Whether the "View options" side panel is expanded on wide screens. Missing means expanded (older saved data). */
  viewOptionsExpanded?: boolean
  /** Whether the "My calendars" sidebar section is expanded. Missing means expanded (older saved data). */
  calendarsExpanded?: boolean
  /** Display only. Missing means light (older saved data). */
  appearance?: Appearance
  /** Display only. Never touched by choosing another appearance. */
  customPalette?: CustomPalette
}

export const SCHEMA_VERSION = 1

export interface AppSnapshot {
  schemaVersion: number
  revision: number
  calendars: Calendar[]
  categories: Category[]
  fixedEvents: FixedEvent[]
  recurrenceExceptions: RecurrenceException[]
  flexibleTasks: FlexibleTask[]
  taskBlocks: TaskBlock[]
  preferences: Preferences
}
