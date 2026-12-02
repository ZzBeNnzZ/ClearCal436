import { z } from 'zod'
import { err, ok, type Result } from '../services/result'
import { SCHEMA_VERSION, type AppSnapshot } from './types'

export interface ValidationIssue {
  path: string
  message: string
}

const id = z.string().min(1)
const instant = z.iso.datetime({ offset: false })
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date as YYYY-MM-DD')
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected a time as HH:mm')
const localEndTime = z.union([localTime, z.literal('24:00')])
const weekday = z.number().int().min(0).max(6)
const timeZone = z.string().refine(isValidTimeZone, 'Unknown time zone')
const priority = z.enum(['high', 'medium', 'low', 'unlisted'])
const density = z.enum(['minimal', 'balanced', 'detailed'])

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

const isAfter = (start: string, end: string) => Date.parse(end) > Date.parse(start)

const timedSpan = z
  .object({ allDay: z.literal(false), start: instant, end: instant, timeZone })
  .refine((s) => isAfter(s.start, s.end), { error: 'End must be after start', path: ['end'] })

const allDaySpan = z
  .object({ allDay: z.literal(true), startDate: localDate, endDateExclusive: localDate, timeZone })
  .refine((s) => s.endDateExclusive > s.startDate, { error: 'End date must be after start date', path: ['endDateExclusive'] })

const recurrence = z.object({
  frequency: z.enum(['daily', 'weekly']),
  interval: z.number().int().min(1),
  weekdays: z.array(weekday).min(1).optional(),
  untilDate: localDate.optional(),
  count: z.number().int().min(1).optional(),
})

const sourceRef = z.object({
  provider: z.enum(['ics', 'google']),
  externalCalendarId: z.string(),
  externalEventId: z.string(),
  recurrenceInstanceKey: z.string().optional(),
  importedAt: instant,
})

const commonItem = {
  id,
  calendarId: id,
  categoryId: id,
  title: z.string().trim().min(1, 'Title is required'),
  priority,
  location: z.string().optional(),
  description: z.string().optional(),
  tags: z.array(z.string()),
  createdAt: instant,
  updatedAt: instant,
}

const fixedEvent = z.object({
  ...commonItem,
  type: z.literal('fixed'),
  span: z.discriminatedUnion('allDay', [timedSpan, allDaySpan]),
  busy: z.boolean(),
  recurrence: recurrence.optional(),
  source: sourceRef.optional(),
})

export const timeWindowSchema = z
  .object({
    daysOfWeek: z.array(weekday).min(1, 'Choose at least one day'),
    startTime: localTime,
    endTime: localEndTime,
    startDate: z.iso.date('Enter a valid date').optional(),
    endDate: z.iso.date('Enter a valid date').optional(),
  })
  // "HH:mm" strings compare correctly as text, and "24:00" sorts after every valid start.
  .refine((w) => w.endTime > w.startTime, { error: 'End time must be after start time', path: ['endTime'] })
  .refine((w) => !w.startDate || !w.endDate || w.endDate >= w.startDate, { error: 'End date must be on or after start date', path: ['endDate'] })

const flexibleTask = z.object({
  ...commonItem,
  type: z.literal('flexible'),
  durationMinutes: z.number().int().positive('Duration must be more than 0 minutes'),
  deadline: instant,
  earliestStart: instant.optional(),
  preferredWindows: z.array(timeWindowSchema).optional(),
  allowSplit: z.boolean(),
  minSessionMinutes: z.number().int().positive('Minimum session must be more than 0 minutes').optional(),
  maxSessionMinutes: z.number().int().positive('Maximum session must be more than 0 minutes').optional(),
  completedAt: instant.optional(),
})

const taskBlock = z
  .object({ id, taskId: id, start: instant, end: instant })
  .refine((b) => isAfter(b.start, b.end), { error: 'Block end must be after start', path: ['end'] })

const recurrenceException = z.object({
  eventId: id,
  originalOccurrenceKey: z.string().min(1),
  cancelled: z.boolean(),
  override: z.record(z.string(), z.unknown()).optional(),
})

const focusRestore = z.object({
  density,
  visibleCalendarIds: z.array(id),
  visiblePriorities: z.array(priority),
  visibleWeekKeys: z.array(z.string()),
})

const preferences = z.object({
  density,
  highContrast: z.boolean(),
  paletteId: z.string().min(1),
  visibleCalendarIds: z.array(id),
  visiblePriorities: z.array(priority),
  visibleWeekKeys: z.array(z.string()),
  schedulingWindows: z.array(timeWindowSchema),
  timeZone,
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  focusMode: z.boolean(),
  focusRestore: focusRestore.optional(),
  viewOptionsExpanded: z.boolean().optional(),
  calendarsExpanded: z.boolean().optional(),
  appearance: z.enum(['light', 'dark', 'colorblind', 'custom']).optional(),
  customPalette: z.object({ base: z.enum(['light', 'dark']), colors: z.record(z.string(), z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Expected a color as #RRGGBB')) }).optional(),
})

export const appSnapshotSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  revision: z.number().int().min(0),
  calendars: z.array(z.object({ id, name: z.string().trim().min(1), categoryId: id, source: z.enum(['local', 'ics', 'google']), sourceCalendarId: z.string().optional() })),
  categories: z.array(z.object({ id, name: z.string().trim().min(1), icon: z.string().min(1), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Expected a color as #RRGGBB') })),
  fixedEvents: z.array(fixedEvent),
  recurrenceExceptions: z.array(recurrenceException),
  flexibleTasks: z.array(flexibleTask),
  taskBlocks: z.array(taskBlock),
  preferences,
})

/** Validate unknown input (storage, backup, import) into a trusted AppSnapshot. Never throws. */
export function parseSnapshot(input: unknown): Result<AppSnapshot, ValidationIssue[]> {
  if (typeof input === 'object' && input !== null && 'schemaVersion' in input && input.schemaVersion !== SCHEMA_VERSION) {
    return err([{ path: 'schemaVersion', message: `Unsupported schema version ${String(input.schemaVersion)}` }])
  }
  const parsed = appSnapshotSchema.safeParse(input)
  if (!parsed.success) {
    return err(parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })))
  }
  // Zod's inferred optionals (`T | undefined`) differ from our exactOptionalPropertyTypes contracts only in typing;
  // the data has been fully validated above.
  const snapshot = parsed.data as AppSnapshot
  const referenceIssues = checkReferences(snapshot)
  return referenceIssues.length > 0 ? err(referenceIssues) : ok(snapshot)
}

function checkReferences(s: AppSnapshot): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const calendarIds = new Set(s.calendars.map((c) => c.id))
  const categoryIds = new Set(s.categories.map((c) => c.id))
  const eventIds = new Set(s.fixedEvents.map((e) => e.id))
  const taskIds = new Set(s.flexibleTasks.map((t) => t.id))

  const checkUnique = (name: string, items: readonly { id: string }[]) => {
    const seen = new Set<string>()
    items.forEach((item, i) => {
      if (seen.has(item.id)) issues.push({ path: `${name}.${i}.id`, message: `Duplicate id "${item.id}"` })
      seen.add(item.id)
    })
  }
  checkUnique('calendars', s.calendars)
  checkUnique('categories', s.categories)
  checkUnique('fixedEvents', s.fixedEvents)
  checkUnique('flexibleTasks', s.flexibleTasks)
  checkUnique('taskBlocks', s.taskBlocks)

  s.calendars.forEach((c, i) => {
    if (!categoryIds.has(c.categoryId)) issues.push({ path: `calendars.${i}.categoryId`, message: 'Unknown category' })
  })
  const checkItem = (name: string, items: readonly { calendarId: string; categoryId: string }[]) => {
    items.forEach((item, i) => {
      if (!calendarIds.has(item.calendarId)) issues.push({ path: `${name}.${i}.calendarId`, message: 'Unknown calendar' })
      if (!categoryIds.has(item.categoryId)) issues.push({ path: `${name}.${i}.categoryId`, message: 'Unknown category' })
    })
  }
  checkItem('fixedEvents', s.fixedEvents)
  checkItem('flexibleTasks', s.flexibleTasks)
  s.taskBlocks.forEach((b, i) => {
    if (!taskIds.has(b.taskId)) issues.push({ path: `taskBlocks.${i}.taskId`, message: 'Unknown task' })
  })
  s.recurrenceExceptions.forEach((x, i) => {
    if (!eventIds.has(x.eventId)) issues.push({ path: `recurrenceExceptions.${i}.eventId`, message: 'Unknown event' })
  })
  return issues
}
