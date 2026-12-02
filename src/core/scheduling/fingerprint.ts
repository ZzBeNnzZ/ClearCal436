import type { AppSnapshot } from '../model/types'

/**
 * A stable fingerprint of everything that decides whether a schedule is still valid (ADR-040).
 *
 * Included: fixed events (id, span, busy, recurrence), exceptions (cancelled, and span/busy overrides), flexible
 * tasks' scheduling fields including priority, task blocks, scheduling windows and the time zone.
 * Excluded: the repository revision and every display preference, calendar visibility, titles, descriptions, tags,
 * categories, colors, calendar names and event priority, so display-only commits never make a plan stale.
 *
 * Not a security hash. A collision could only miss a stale-but-valid plan; confirmation revalidates every block.
 */

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`
  }
  return value === undefined ? 'null' : JSON.stringify(value)
}

const sortedBy = <T>(list: readonly T[], key: (item: T) => string): T[] => [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))

/** cyrb53: a fast, well distributed 53-bit hash (hex, 14 digits). Also used for candidate ids. */
export function cyrb53(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

export function schedulingFingerprint(s: AppSnapshot): string {
  const events = sortedBy(s.fixedEvents, (e) => e.id).map((e) => ({ id: e.id, span: e.span, busy: e.busy, recurrence: e.recurrence }))
  const exceptions = sortedBy(s.recurrenceExceptions, (x) => `${x.eventId}|${x.originalOccurrenceKey}`).map((x) => ({
    eventId: x.eventId,
    key: x.originalOccurrenceKey,
    cancelled: x.cancelled,
    span: x.override?.span,
    busy: x.override?.busy,
  }))
  const tasks = sortedBy(s.flexibleTasks, (t) => t.id).map((t) => ({
    id: t.id,
    priority: t.priority,
    durationMinutes: t.durationMinutes,
    deadline: t.deadline,
    earliestStart: t.earliestStart,
    preferredWindows: t.preferredWindows ? sortedBy(t.preferredWindows.map(windowForm), canonical) : undefined,
    allowSplit: t.allowSplit,
    minSessionMinutes: t.minSessionMinutes,
    maxSessionMinutes: t.maxSessionMinutes,
    completedAt: t.completedAt,
  }))
  const blocks = sortedBy(s.taskBlocks, (b) => b.id).map((b) => ({ id: b.id, taskId: b.taskId, start: b.start, end: b.end }))
  const windows = sortedBy(s.preferences.schedulingWindows.map(windowForm), canonical)
  const body = canonical({ events, exceptions, tasks, blocks, windows, timeZone: s.preferences.timeZone })
  return `sf1:e${String(events.length)}:t${String(tasks.length)}:b${String(blocks.length)}:x${String(exceptions.length)}:${cyrb53(body)}`
}

function windowForm(w: { daysOfWeek: number[]; startTime: string; endTime: string; startDate?: string; endDate?: string }) {
  return { ...w, daysOfWeek: [...w.daysOfWeek].sort((a, b) => a - b) }
}
