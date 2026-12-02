import { expandAgenda } from '../../core/agenda/items'
import type { AppSnapshot, Id, LocalDate, TaskBlock } from '../../core/model/types'
import { formatMinutes, isOverdue, taskProgress, taskStatus } from '../../core/schedule/taskStatus'
import { alignUp } from '../../core/scheduling/grid'
import type { DiagnosticCode, GeneratedCandidate, ProposalResult, SelectedCandidate, SelectionReason } from '../../core/scheduling/types'
import { addDaysToLocalDate, instantFromLocal, localDateOf } from '../../core/time/dates'
import { formatShortDate, formatTime } from '../../core/time/format'
import { effectiveCategories } from '../../core/appearance/palettes'

// ---- What can be scheduled (reuses the task status and progress calculations) ----

export interface Schedulable {
  /** Tasks with time still to place that are not completed or overdue. */
  tasks: number
  remainingMinutes: number
  /** Fully scheduled tasks that still have future blocks Reorganize could move. */
  movableOnly: number
  overdue: number
  canGenerate: boolean
  /** Why the action is unavailable, or null. */
  reason: string | null
}

export function schedulable(s: AppSnapshot, now: Date): Schedulable {
  let tasks = 0
  let remainingMinutes = 0
  let movableOnly = 0
  let overdue = 0
  for (const task of s.flexibleTasks) {
    const progress = taskProgress(s, task.id)
    const status = taskStatus(task, progress)
    if (status === 'completed') continue
    if (isOverdue(task, now)) {
      overdue += 1
      continue
    }
    if (progress.remainingMinutes > 0) {
      tasks += 1
      remainingMinutes += progress.remainingMinutes
    } else if (progress.blocks.some((b) => Date.parse(b.start) >= alignUp(now.getTime()))) movableOnly += 1
  }
  const canGenerate = tasks + movableOnly > 0
  const reason = canGenerate
    ? null
    : s.flexibleTasks.length === 0
      ? 'There are no flexible tasks yet. Add one to have it scheduled.'
      : 'Nothing to schedule: every task is completed, past its deadline or already has all its time.'
  return { tasks, remainingMinutes, movableOnly, overdue, canGenerate, reason }
}

// ---- Describing candidates ----

const LABEL: Record<SelectionReason, string> = {
  'best-overall': 'Best overall',
  'most-coverage': 'Most time scheduled',
  'priority-coverage': 'Priorities first',
  'finish-early': 'Finish early',
  'balanced-workload': 'Balanced workload',
  'fewer-interruptions': 'Fewer interruptions',
  'more-breathing-room': 'More breathing room',
  'least-changes': 'Least changes',
  'next-best': 'Another arrangement',
}
export const objectiveLabel = (reason: SelectionReason): string => LABEL[reason]

export interface CandidateView {
  label: string
  benefit: string
  /** Short facts: tasks accommodated, scheduled and unscheduled time, sessions. */
  facts: string[]
  partial: boolean
  unscheduled: { taskId: Id; title: string; minutes: number }[]
}

function when(iso: string, zone: string): string {
  return `${formatShortDate(localDateOf(iso, zone))}, ${formatTime(iso, zone)}`
}

export function describeCandidate(c: SelectedCandidate, s: AppSnapshot): CandidateView {
  const zone = s.preferences.timeZone
  const m = c.metrics
  const titles = new Map(s.flexibleTasks.map((t) => [t.id, t.title]))
  const total = m.scheduledMinutes + m.unscheduledMinutes
  const sessions = (n: number) => `${String(n)} ${n === 1 ? 'session' : 'sessions'}`
  const days = (n: number) => `${String(n)} ${n === 1 ? 'day' : 'days'}`
  const facts = [
    `${String(m.fullyAccommodatedTasks)} of ${String(m.eligibleTasks)} ${m.eligibleTasks === 1 ? 'task' : 'tasks'} fully scheduled`,
    `Scheduled: ${formatMinutes(m.scheduledMinutes)}`,
    `Not scheduled: ${m.unscheduledMinutes === 0 ? 'none' : formatMinutes(m.unscheduledMinutes)}`,
    c.candidate.mode === 'reorganize' ? `${sessions(m.proposedSessions)} added or moved, ${String(m.existingBlocks.kept)} kept` : `${sessions(m.proposedSessions)} on ${days(m.workingDaysUsed)}`,
  ]
  const lastEnd = m.completion.flatMap((x) => (x.completesAt ? [x.completesAt] : [])).sort().at(-1)
  const busiest = Math.max(0, ...m.dailyLoad.map((d) => d.minutes))
  let benefit: string
  switch (c.objective) {
    case 'best-overall':
      benefit = c.tier === 'partial' ? 'Leaves the least high-priority work unscheduled.' : 'The best overall balance of finishing early, an even workload, few interruptions and room to breathe.'
      break
    case 'most-coverage':
      benefit = `Schedules the most time: ${formatMinutes(m.scheduledMinutes)} of ${formatMinutes(total)}.`
      break
    case 'priority-coverage':
      benefit = 'Protects your higher-priority tasks first.'
      break
    case 'finish-early':
      benefit = lastEnd ? `Finishes soonest: your last session ends ${when(lastEnd, zone)}.` : 'Finishes as early as possible.'
      break
    case 'balanced-workload':
      benefit = `Spreads the work over ${days(m.workingDaysUsed)}; the busiest day has ${formatMinutes(busiest)}.`
      break
    case 'fewer-interruptions':
      benefit = `Fewest interruptions: ${sessions(m.totalSessions)} over ${days(m.workingDaysUsed)}.`
      break
    case 'more-breathing-room':
      benefit = m.raw.breathing === 0 ? 'Keeps at least 15 minutes between every session and your other commitments.' : 'Leaves the most room around sessions and avoids very long days.'
      break
    case 'least-changes':
      benefit = `Disturbs your plan least: ${String(m.existingBlocks.kept)} existing ${m.existingBlocks.kept === 1 ? 'block stays' : 'blocks stay'}, ${String(m.existingBlocks.moved + m.existingBlocks.replaced)} change.`
      break
    case 'next-best':
      benefit = `Another good arrangement: ${sessions(m.totalSessions)} over ${days(m.workingDaysUsed)}.`
      break
  }
  const unscheduled = c.candidate.allocations.filter((a) => a.unscheduledMinutes > 0).map((a) => ({ taskId: a.taskId, title: titles.get(a.taskId) ?? 'Task', minutes: a.unscheduledMinutes }))
  return { label: LABEL[c.objective], benefit, facts, partial: !c.candidate.complete, unscheduled }
}

// ---- Outcome messages ----

export interface Notice {
  tone: 'info' | 'warning'
  text: string
  reasons: string[]
}

function reasonFor(code: DiagnosticCode, titles: string[]): string | null {
  const names = titles.join(', ')
  switch (code) {
    case 'insufficient-total-time':
      return `${names} does not have enough free time before its deadline.`
    case 'no-usable-time':
      return `${names} has no free time inside its scheduling hours before its deadline.`
    case 'insufficient-uninterrupted-time':
      return `${names} needs one uninterrupted block longer than any free gap. Allowing it to be split may help.`
    case 'sessions-too-short':
    case 'incompatible-session-constraints':
      return `${names} has session settings that cannot be met.`
    case 'competing-tasks':
      return `These tasks compete for the same free time: ${names}.`
    default:
      return null
  }
}

/** Plain-language outcome. Proven impossibility and a search that merely ended are never mixed up. */
export function outcomeNotice(p: ProposalResult, s: AppSnapshot): Notice | null {
  const titles = new Map(s.flexibleTasks.map((t) => [t.id, t.title]))
  const proven = p.generation.analysis.status === 'infeasible-proven'
  const reasons = proven
    ? p.generation.analysis.diagnostics.flatMap((d) => (d.certainty === 'proven' ? [reasonFor(d.code, d.taskIds.map((id) => titles.get(id) ?? 'A task'))] : [])).filter((r): r is string => r !== null)
    : []
  const limit = p.generation.search.limitReached ? ' The search also reached its limits.' : ''
  if (p.kind === 'nothing-to-schedule') return { tone: 'info', text: 'There is nothing to schedule right now.', reasons: [] }
  if (p.kind === 'no-valid-reorganization') return { tone: 'info', text: 'ClearCal could not find a better arrangement. Your current schedule stays exactly as it is.', reasons }
  if (p.candidates.length === 0) {
    return proven
      ? { tone: 'warning', text: 'No schedule is possible for these tasks within your calendar and scheduling hours. ClearCal proved this from your calendar.', reasons }
      : { tone: 'warning', text: `ClearCal did not find a schedule. This does not prove that none exists.${limit}`, reasons: [] }
  }
  if (p.tier === 'partial') {
    return proven
      ? { tone: 'warning', text: 'Not everything can fit. ClearCal proved this from your calendar, so these options schedule as much as possible.', reasons }
      : { tone: 'warning', text: `ClearCal could not fit everything. It did not prove this is impossible, so a better schedule may exist.${limit}`, reasons: [] }
  }
  return null
}

/** Work the schedule does not cover: overdue tasks and tasks planned only up to the horizon. */
export function excludedNotes(p: ProposalResult, s: AppSnapshot): string[] {
  const titles = new Map(s.flexibleTasks.map((t) => [t.id, t.title]))
  const names = (ids: Id[]) => ids.map((id) => titles.get(id) ?? 'A task').join(', ')
  const notes: string[] = []
  const overdue = p.generation.outstandingNotCovered.filter((e) => e.reason === 'deadline-passed').map((e) => e.taskId)
  const unselected = p.generation.outstandingNotCovered.filter((e) => e.reason === 'not-selected').map((e) => e.taskId)
  if (overdue.length > 0) notes.push(`Overdue and not scheduled: ${names(overdue)}. Change their deadlines to include them.`)
  if (unselected.length > 0) notes.push(`Left out of this request: ${names(unselected)}.`)
  const far = p.generation.beyondHorizonTaskIds
  if (far.length > 0) notes.push(`Planned only up to ${formatShortDate(localDateOf(new Date(p.generation.horizon.end - 1).toISOString(), s.preferences.timeZone))}: ${names(far)} (deadline is further away).`)
  return notes
}

// ---- Preview ----

export interface PreviewRow {
  key: string
  start: string
  end: string
  allDay: boolean
  title: string
  kind: 'existing' | 'proposed' | 'removed'
  note: string | null
  color: string | null
}
export interface PreviewDay {
  date: LocalDate
  rows: PreviewRow[]
}
export interface Preview {
  days: PreviewDay[]
  counts: { added: number; kept: number; moved: number; replaced: number }
}

/**
 * The candidate laid over the existing calendar, as plain data. Reads the snapshot and never changes it.
 * In Reorganize, each replaced block is paired in time order with a new session ("moved"); extra old blocks count as
 * "replaced" (merged into fewer sessions) and extra new sessions as "added".
 */
export function buildPreview(s: AppSnapshot, candidate: GeneratedCandidate, now: Date): Preview {
  const zone = s.preferences.timeZone
  const nowRounded = alignUp(now.getTime())
  const tasks = new Map(s.flexibleTasks.map((t) => [t.id, t]))
  const colorOf = (taskId: Id) => effectiveCategories(s).find((c) => c.id === tasks.get(taskId)?.categoryId)?.color ?? null
  const counts = { added: 0, kept: 0, moved: 0, replaced: 0 }
  const rows: PreviewRow[] = []
  const replacedIds = new Set<Id>()
  const byTime = (a: { start: string }, b: { start: string }) => Date.parse(a.start) - Date.parse(b.start)

  for (const a of candidate.allocations) {
    const title = tasks.get(a.taskId)?.title ?? 'Task'
    const keep = new Set([...a.retainedBlockIds, ...a.pinnedBlockIds])
    counts.kept += a.retainedBlockIds.length
    const old: TaskBlock[] =
      candidate.mode === 'reorganize' ? s.taskBlocks.filter((b) => b.taskId === a.taskId && Date.parse(b.start) >= nowRounded && !keep.has(b.id)).sort(byTime) : []
    const fresh = [...a.newBlocks].sort(byTime)
    fresh.forEach((b, i) => {
      const from = old[i]
      if (from) counts.moved += 1
      else counts.added += 1
      rows.push({
        key: `new|${a.taskId}|${b.start}`,
        start: b.start,
        end: b.end,
        allDay: false,
        title,
        kind: 'proposed',
        note: from ? `Moved from ${when(from.start, zone)}` : candidate.mode === 'reorganize' ? 'New session' : null,
        color: colorOf(a.taskId),
      })
    })
    old.forEach((b, i) => {
      replacedIds.add(b.id)
      const moved = i < fresh.length
      if (!moved) counts.replaced += 1
      rows.push({ key: `old|${b.id}`, start: b.start, end: b.end, allDay: false, title, kind: 'removed', note: moved ? 'Moves to its new time' : 'Replaced by fewer, longer sessions', color: colorOf(a.taskId) })
    })
  }

  const changed = rows.map((r) => localDateOf(r.start, zone)).sort()
  const first = changed[0]
  const last = changed.at(-1)
  if (!first || !last) return { days: [], counts }
  const shown = new Set(changed)
  const range = { start: instantFromLocal(first, '00:00', zone), end: instantFromLocal(addDaysToLocalDate(last, 1), '00:00', zone) }
  for (const item of expandAgenda(s, range).items) {
    if (item.kind === 'block' && replacedIds.has(item.blockId)) continue
    const date = localDateOf(item.start, zone)
    if (!shown.has(date)) continue
    const category = effectiveCategories(s).find((c) => c.id === item.categoryId)
    rows.push({ key: `old|${item.id}`, start: item.start, end: item.end, allDay: item.allDay, title: item.title, kind: 'existing', note: null, color: category?.color ?? null })
  }
  const days = [...shown].sort().map((date) => ({
    date,
    rows: rows.filter((r) => localDateOf(r.start, zone) === date).sort((x, y) => Number(y.allDay) - Number(x.allDay) || byTime(x, y) || x.key.localeCompare(y.key)),
  }))
  return { days, counts }
}
