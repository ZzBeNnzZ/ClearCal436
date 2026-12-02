import type { AppSnapshot, FlexibleTask, Id, ISOInstant, SchedulePlan } from '../model/types'
import { busyIntervals } from '../schedule/busy'
import { taskProgress } from '../schedule/taskStatus'
import { fitsWindows } from '../schedule/windows'
import { addDaysToLocalDate, instantFromLocal, localDateOf } from '../time/dates'
import { overlaps, type Interval } from '../time/intervals'
import { freeIntervals, slotStarts } from './candidates'
import { describeDiagnosis, describePlan } from './explain'
import { effectiveWindowIntervals, roundUpToSlot, taskWindows } from './windows'

// Deterministic suggestion engine (SPEC §4). Pure: it reads the snapshot and never writes.

export const HORIZON_WEEKS = 26
export const PLAN_PAGE_SIZE = 3
const MINUTE = 60_000
const WEEK_MS = 7 * 86_400_000
export const MIN_SEGMENT_MINUTES = 30
const MIN_SEGMENT_MS = MIN_SEGMENT_MINUTES * MINUTE

export type ReasonCode = 'continuous' | 'split' | 'no-conflicts' | 'before-deadline' | 'within-your-hours' | 'within-task-hours' | 'outside-usual-hours'

export interface SuggestedPlan extends SchedulePlan {
  /** `${taskId}:${block starts}`; stable for the same inputs. */
  id: string
  reasonCodes: ReasonCode[]
  /** True when a block lies outside the task's usual hours (only after the user asks to relax them). */
  relaxed: boolean
}

export type DiagnosisCode = 'deadline-passed' | 'no-time-before-deadline' | 'no-continuous-slot' | 'insufficient-total-time' | 'windows-too-narrow'
export type DiagnosisAction = 'allow-split' | 'widen-hours' | 'change-deadline' | 'shorten-duration' | 'schedule-manually'

export interface Diagnosis {
  code: DiagnosisCode
  availableMinutes: number
  requiredMinutes: number
  suggestions: DiagnosisAction[]
  message: string
}

export type SuggestResult =
  | { kind: 'plans'; plans: SuggestedPlan[]; hasMore: boolean; searchedUntil: ISOInstant; horizonCapped: boolean }
  | { kind: 'already-scheduled' }
  | { kind: 'unavailable'; message: string }
  | { kind: 'none'; diagnosis: Diagnosis }

export interface SuggestOptions {
  offset?: number
  limit?: number
  relax?: 'whole-day'
  /** Reschedule mode: plan this many minutes instead of the task's remaining minutes. */
  durationMinutes?: number
  /** Reschedule mode: the block being replaced does not count as busy. */
  excludeBlockId?: Id
}

interface SearchSpace {
  free: Interval[]
  searchedUntil: ISOInstant
  horizonCapped: boolean
}

const isoOf = (ms: number) => new Date(ms).toISOString()

function searchSpace(s: AppSnapshot, task: FlexibleTask, now: Date, opts: SuggestOptions): SearchSpace {
  const lower = Math.max(roundUpToSlot(now), task.earliestStart ? Date.parse(task.earliestStart) : -Infinity)
  const horizonEnd = lower + HORIZON_WEEKS * WEEK_MS
  const deadline = Date.parse(task.deadline)
  const upper = Math.min(deadline, horizonEnd)
  const base = { searchedUntil: isoOf(Math.max(upper, lower)), horizonCapped: deadline > horizonEnd }
  if (!(upper > lower)) return { ...base, free: [] }
  const range = { start: isoOf(lower), end: isoOf(upper) }
  const windows = effectiveWindowIntervals(task, s.preferences, now, range, opts.relax ? { relax: opts.relax } : {})
  const busy = busyIntervals(s, range, opts.excludeBlockId ? { excludeBlockId: opts.excludeBlockId } : {})
  return { ...base, free: freeIntervals(windows, busy) }
}

/**
 * Every continuous slot in a fixed order: the earliest slot of each local day first (diversity), then the
 * remaining slots that do not overlap anything already listed, earliest first.
 */
function continuousCandidates(free: readonly Interval[], durationMs: number, zone: string): Interval[] {
  const firsts: Interval[] = []
  const later: Interval[] = []
  const takenByDay = new Map<string, Interval[]>()
  // Local day of each slot; only recomputed when a slot passes the next local midnight (keeps long horizons fast).
  let day = ''
  let nextMidnight = -Infinity
  for (const f of free) {
    for (const start of slotStarts(f, durationMs)) {
      const slot = { start, end: start + durationMs }
      if (start >= nextMidnight) {
        day = localDateOf(isoOf(start), zone)
        nextMidnight = Date.parse(instantFromLocal(addDaysToLocalDate(day, 1), '00:00', zone))
      }
      const taken = takenByDay.get(day)
      if (!taken) {
        takenByDay.set(day, [slot])
        firsts.push(slot)
      } else if (!taken.some((t) => overlaps(t, slot))) {
        taken.push(slot)
        later.push(slot)
      }
    }
  }
  return [...firsts, ...later]
}

/** Free time that can hold a split segment, with starts snapped to the slot grid. */
function usablePieces(free: readonly Interval[]): Interval[] {
  return free.map((f) => ({ start: roundUpToSlot(f.start), end: f.end })).filter((p) => p.end - p.start >= MIN_SEGMENT_MS)
}

/** Fill pieces in the given order. Never leaves a remainder under the minimum segment for a later piece. */
function allocate(pieces: readonly Interval[], requiredMs: number): Interval[] | null {
  let remaining = requiredMs
  const blocks: Interval[] = []
  for (const piece of pieces) {
    if (remaining <= 0) break
    let take = Math.min(remaining, piece.end - piece.start)
    const left = remaining - take
    if (left > 0 && left < MIN_SEGMENT_MS) take = remaining - MIN_SEGMENT_MS
    if (take < MIN_SEGMENT_MS && take !== remaining) continue
    blocks.push({ start: piece.start, end: piece.start + take })
    remaining -= take
  }
  return remaining === 0 ? blocks.sort((a, b) => a.start - b.start) : null
}

function isValidSplit(blocks: readonly Interval[], requiredMs: number): boolean {
  const total = blocks.reduce((sum, b) => sum + b.end - b.start, 0)
  return total === requiredMs
    && blocks.slice(0, -1).every((b) => b.end - b.start >= MIN_SEGMENT_MS)
    && blocks.every((b, i) => b.end > b.start && (i === 0 || b.start >= (blocks[i - 1] as Interval).end))
}

/** SPEC §4.3 split strategies: fewest blocks, earliest finish, and earliest finish from the second day. */
function splitCandidates(free: readonly Interval[], requiredMs: number, zone: string): Interval[][] {
  const pieces = usablePieces(free)
  const first = pieces[0]
  if (!first) return []
  const firstDay = localDateOf(isoOf(first.start), zone)
  const strategies = [
    allocate([...pieces].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start), requiredMs),
    allocate(pieces, requiredMs),
    allocate(pieces.filter((p) => localDateOf(isoOf(p.start), zone) > firstDay), requiredMs),
  ]
  const unique = new Map<string, Interval[]>()
  for (const blocks of strategies) {
    if (blocks && isValidSplit(blocks, requiredMs)) unique.set(blocks.map((b) => b.start).join(','), blocks)
  }
  const lastEnd = (blocks: Interval[]) => (blocks.at(-1) as Interval).end
  return [...unique.values()].sort((a, b) => a.length - b.length || lastEnd(a) - lastEnd(b) || (a[0] as Interval).start - (b[0] as Interval).start)
}

function availableMinutes(free: readonly Interval[]): number {
  return Math.floor(usablePieces(free).reduce((sum, p) => sum + p.end - p.start, 0) / MINUTE)
}

function buildPlan(s: AppSnapshot, task: FlexibleTask, blocks: Interval[]): SuggestedPlan {
  const zone = s.preferences.timeZone
  const planBlocks = [...blocks].sort((a, b) => a.start - b.start).map((b) => ({ start: isoOf(b.start), end: isoOf(b.end) }))
  const windows = taskWindows(task, s.preferences)
  const relaxed = planBlocks.some((b) => !fitsWindows(windows, b.start, b.end, zone))
  const reasonCodes: ReasonCode[] = [
    planBlocks.length > 1 ? 'split' : 'continuous',
    'no-conflicts',
    'before-deadline',
    relaxed ? 'outside-usual-hours' : task.preferredWindows ? 'within-task-hours' : 'within-your-hours',
  ]
  return {
    id: `${task.id}:${planBlocks.map((b) => b.start).join(',')}`,
    taskId: task.id,
    blocks: planBlocks,
    totalMinutes: blocks.reduce((sum, b) => sum + Math.round((b.end - b.start) / MINUTE), 0),
    reasonCodes,
    relaxed,
    description: describePlan({ blocks: planBlocks, relaxed }, task, zone),
  }
}

export function suggestPlans(s: AppSnapshot, taskId: Id, now: Date, opts: SuggestOptions = {}): SuggestResult {
  const task = s.flexibleTasks.find((t) => t.id === taskId)
  if (!task) return { kind: 'unavailable', message: 'This task is no longer available.' }
  if (task.completedAt) return { kind: 'unavailable', message: 'This task is already complete.' }
  const required = opts.durationMinutes ?? taskProgress(s, taskId).remainingMinutes
  if (required <= 0) return { kind: 'already-scheduled' }

  const offset = opts.offset ?? 0
  const limit = opts.limit ?? PLAN_PAGE_SIZE
  const zone = s.preferences.timeZone
  const requiredMs = required * MINUTE
  if (Date.parse(task.deadline) <= now.getTime()) return { kind: 'none', diagnosis: diagnose(task, 'deadline-passed', 0, required, false, zone) }

  const space = searchSpace(s, task, now, opts)
  const candidates = findCandidates(space.free, requiredMs, task.allowSplit, zone)
  if (candidates.length > 0) {
    return {
      kind: 'plans',
      plans: candidates.slice(offset, offset + limit).map((blocks) => buildPlan(s, task, blocks)),
      hasMore: candidates.length > offset + limit,
      searchedUntil: space.searchedUntil,
      horizonCapped: space.horizonCapped,
    }
  }

  const available = availableMinutes(space.free)
  const relaxFits = !opts.relax && findCandidates(searchSpace(s, task, now, { ...opts, relax: 'whole-day' }).free, requiredMs, true, zone).length > 0
  const code: DiagnosisCode =
    available === 0 ? (relaxFits ? 'windows-too-narrow' : 'no-time-before-deadline')
    : !task.allowSplit && splitCandidates(space.free, requiredMs, zone).length > 0 ? 'no-continuous-slot'
    : 'insufficient-total-time'
  return { kind: 'none', diagnosis: diagnose(task, code, available, required, relaxFits, zone) }
}

/** Continuous plans first; splitting only when no continuous block fits and the task allows it (SPEC §4.3). */
function findCandidates(free: readonly Interval[], requiredMs: number, allowSplit: boolean, zone: string): Interval[][] {
  const continuous = continuousCandidates(free, requiredMs, zone).map((slot) => [slot])
  return continuous.length > 0 || !allowSplit ? continuous : splitCandidates(free, requiredMs, zone)
}

function diagnose(task: FlexibleTask, code: DiagnosisCode, available: number, required: number, relaxFits: boolean, zone: string): Diagnosis {
  const widen: DiagnosisAction[] = relaxFits ? ['widen-hours'] : []
  const suggestions: Record<DiagnosisCode, DiagnosisAction[]> = {
    'deadline-passed': ['change-deadline', 'schedule-manually'],
    'no-time-before-deadline': ['change-deadline', 'schedule-manually'],
    'windows-too-narrow': ['widen-hours', 'change-deadline', 'schedule-manually'],
    'no-continuous-slot': ['allow-split', ...widen, 'change-deadline', 'schedule-manually'],
    'insufficient-total-time': [...widen, 'shorten-duration', 'change-deadline', 'schedule-manually'],
  }
  return {
    code,
    availableMinutes: available,
    requiredMinutes: required,
    suggestions: suggestions[code],
    message: describeDiagnosis(code, { task, availableMinutes: available, requiredMinutes: required }, zone),
  }
}
