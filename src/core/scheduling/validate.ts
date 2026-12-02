import type { AppSnapshot, FlexibleTask, Id, TaskBlock } from '../model/types'
import { checkedBusyIntervals } from '../schedule/busy'
import { fitsWindows } from '../schedule/windows'
import type { Interval } from '../time/intervals'
import { horizonCapMs } from './availability'
import { SCHEDULING } from './constants'
import { alignUp, isOnGrid } from './grid'
import type { GeneratedCandidate, ScheduleRequest, TaskAllocation, ValidationReport, Violation, ViolationCode } from './types'

/**
 * Independent validation of a candidate (SPEC §4.2 hard constraints). It re-derives everything from the snapshot, the
 * clock and the request: eligibility, preserved and movable blocks, busy time (hidden calendars included), windows,
 * deadlines, session rules and totals. It shares no code with the generator, the search or the scoring; it reads only
 * the calendar facts (busy time, windows) and the grid policy that the specification says both sides use.
 *
 * It judges the candidate's own claims too: totals, statuses and the `complete` flag must match what the blocks
 * actually achieve. A valid report is the only thing that may mark a candidate as validated.
 */
const MIN = 60_000
const minutesOf = (b: { start: string; end: string }) => (Date.parse(b.end) - Date.parse(b.start)) / MIN
const sumMinutes = (list: readonly { start: string; end: string }[]) => list.reduce((t, b) => t + minutesOf(b), 0)

export function validateCandidate(s: AppSnapshot, now: Date, request: ScheduleRequest, candidate: GeneratedCandidate, options: { maxOccurrences?: number } = {}): ValidationReport {
  const violations: Violation[] = []
  const add = (code: ViolationCode, message: string, ids: { taskId?: Id; blockId?: Id } = {}) => {
    violations.push({ code, message, ...ids })
  }
  const nowMs = now.getTime()
  const nowRounded = alignUp(nowMs)
  const zone = s.preferences.timeZone
  const reorganize = request.mode === 'reorganize'
  if (candidate.mode !== request.mode) add('mode-mismatch', `The candidate was built for ${candidate.mode}, not ${request.mode}`)

  const requested = request.taskIds ? new Set(request.taskIds) : null
  const tasks = new Map<Id, FlexibleTask>(s.flexibleTasks.map((t) => [t.id, t]))
  const blocksOf = (id: Id): TaskBlock[] => s.taskBlocks.filter((b) => b.taskId === id)
  const movableOf = (id: Id): TaskBlock[] => (reorganize ? blocksOf(id).filter((b) => Date.parse(b.start) >= nowRounded) : [])

  // Which tasks are eligible, derived from the snapshot alone.
  const eligible = new Set<Id>()
  const outstanding: Id[] = []
  for (const t of s.flexibleTasks) {
    const all = blocksOf(t.id)
    if (requested && !requested.has(t.id)) {
      if (t.completedAt === undefined && t.durationMinutes - sumMinutes(all) > 0) outstanding.push(t.id)
      continue
    }
    if (t.completedAt !== undefined) continue
    if (Date.parse(t.deadline) <= nowMs) {
      outstanding.push(t.id)
      continue
    }
    const movable = movableOf(t.id)
    const preserved = all.filter((b) => !movable.includes(b))
    if (Math.max(0, t.durationMinutes - sumMinutes(preserved)) === 0 && movable.length === 0) continue
    eligible.add(t.id)
  }

  // The tasks the candidate touches, and the blocks it replaces.
  const seen = new Set<Id>()
  const replaced = new Set<Id>()
  const accepted: { allocation: TaskAllocation; task: FlexibleTask }[] = []
  for (const a of candidate.allocations) {
    const task = tasks.get(a.taskId)
    if (!task) {
      add('unknown-task', `Task ${a.taskId} does not exist`, { taskId: a.taskId })
      continue
    }
    if (seen.has(a.taskId)) {
      add('duplicate-allocation', `Task ${a.taskId} appears twice`, { taskId: a.taskId })
      continue
    }
    seen.add(a.taskId)
    if (!eligible.has(a.taskId)) {
      add('ineligible-task', `Task ${a.taskId} is completed, expired, not selected or has nothing left to place`, { taskId: a.taskId })
      continue
    }
    accepted.push({ allocation: a, task })
    const movableIds = new Set(movableOf(a.taskId).map((b) => b.id))
    const retained = new Set(a.retainedBlockIds)
    const pinned = new Set(a.pinnedBlockIds)
    if (!reorganize && (retained.size > 0 || pinned.size > 0)) add('retention-not-allowed', 'Keep mode cannot retain or flag existing blocks', { taskId: a.taskId })
    for (const id of [...a.retainedBlockIds, ...a.pinnedBlockIds]) {
      if (reorganize && !movableIds.has(id)) add('invalid-reference', `Block ${id} is not a movable block of ${a.taskId}`, { taskId: a.taskId, blockId: id })
    }
    for (const id of retained) if (pinned.has(id)) add('invalid-reference', `Block ${id} is both retained and flagged`, { taskId: a.taskId, blockId: id })
    if (retained.size !== a.retainedBlockIds.length || pinned.size !== a.pinnedBlockIds.length) add('invalid-reference', 'A block is listed twice', { taskId: a.taskId })
    if (reorganize) for (const id of movableIds) if (!retained.has(id) && !pinned.has(id)) replaced.add(id)
  }

  // Busy time: every calendar (hidden ones included), preserved, retained and flagged blocks; replaced blocks are free.
  const deadlines = accepted.map((x) => Date.parse(x.task.deadline))
  const cap = horizonCapMs(nowMs, zone)
  const rangeEnd = Math.min(cap, deadlines.length === 0 ? nowRounded : Math.max(...deadlines))
  let busy: Interval[] = []
  if (rangeEnd > nowRounded) {
    const checked = checkedBusyIntervals(s, { start: new Date(nowRounded).toISOString(), end: new Date(rangeEnd).toISOString() }, { excludeBlockIds: replaced, ...(options.maxOccurrences === undefined ? {} : { maxOccurrences: options.maxOccurrences }) })
    if (checked.truncatedEventIds.length > 0) add('incomplete-busy-time', `Busy time of ${checked.truncatedEventIds.join(', ')} could not be fully expanded`)
    busy = checked.intervals
  }

  const placedNew: { taskId: Id; start: number; end: number }[] = []
  for (const { allocation: a, task } of accepted) {
    const all = blocksOf(a.taskId)
    const movable = movableOf(a.taskId)
    const movableIds = new Set(movable.map((b) => b.id))
    const preserved = all.filter((b) => !movableIds.has(b.id))
    const pinnedBlocks = movable.filter((b) => a.pinnedBlockIds.includes(b.id))
    const retainedBlocks = movable.filter((b) => a.retainedBlockIds.includes(b.id))
    const free = movable.filter((b) => !a.pinnedBlockIds.includes(b.id))
    const windows = task.preferredWindows ?? s.preferences.schedulingWindows
    const minSession = task.minSessionMinutes ?? SCHEDULING.defaultMinSessionMinutes
    const maxSession = task.maxSessionMinutes
    const deadline = Date.parse(task.deadline)

    const need = Math.max(0, task.durationMinutes - sumMinutes(preserved) - sumMinutes(pinnedBlocks))
    const target = reorganize ? Math.max(need, sumMinutes(free)) : need
    const fresh = [...a.newBlocks].sort((x, y) => Date.parse(x.start) - Date.parse(y.start))
    const newMinutes = sumMinutes(fresh)
    const placed = newMinutes + sumMinutes(retainedBlocks)

    fresh.forEach((b, i) => {
      const start = Date.parse(b.start)
      const end = Date.parse(b.end)
      const at = { taskId: a.taskId }
      if (!(end > start) || (end - start) % MIN !== 0) {
        add('bad-duration', `A block of ${a.taskId} is empty, reversed or not a whole number of minutes`, at)
        return
      }
      if (!isOnGrid(start)) add('off-grid', `A block of ${a.taskId} does not start on the 15-minute grid`, at)
      if (start < nowRounded) add('in-past', `A block of ${a.taskId} starts before now`, at)
      if (task.earliestStart !== undefined && start < Date.parse(task.earliestStart)) add('before-earliest', `A block of ${a.taskId} starts before its earliest start`, at)
      if (end > deadline) add('after-deadline', `A block of ${a.taskId} ends after its deadline`, at)
      if (end > cap) add('beyond-horizon', `A block of ${a.taskId} lies beyond the planning horizon`, at)
      if (!fitsWindows(windows, b.start, b.end, zone)) add('outside-window', `A block of ${a.taskId} is outside its permitted hours`, at)
      if (busy.some((x) => start < x.end && x.start < end)) add('overlaps-busy', `A block of ${a.taskId} overlaps busy time or an existing block`, at)
      const next = fresh[i + 1]
      if (next && Date.parse(next.start) <= end) add('touching-sessions', `Sessions of ${a.taskId} touch or overlap`, at)
      const length = (end - start) / MIN
      if (maxSession !== undefined && length > maxSession) add('session-too-long', `A session of ${a.taskId} is longer than ${String(maxSession)} minutes`, at)
      if (task.allowSplit && length < minSession && !(need < minSession && fresh.length === 1)) add('session-too-short', `A session of ${a.taskId} is shorter than ${String(minSession)} minutes`, at)
      placedNew.push({ taskId: a.taskId, start, end })
    })
    if (!task.allowSplit && (fresh.length > 1 || (fresh.length === 1 && retainedBlocks.length > 0))) add('split-not-allowed', `${a.taskId} cannot be split`, { taskId: a.taskId })

    // Totals and the candidate's own claims.
    if (placed > target + 1e-9) add('over-allocated', `${a.taskId} gets ${String(placed)} minutes but needs ${String(target)}`, { taskId: a.taskId })
    if (reorganize && placed + 1e-9 < sumMinutes(free)) add('allocation-reduced', `${a.taskId} would lose previously allocated time`, { taskId: a.taskId })
    const unscheduled = Math.max(0, target - placed)
    const status = unscheduled === 0 ? 'complete' : placed > 0 ? 'partial' : 'none'
    const mismatches: string[] = []
    if (a.targetMinutes !== target) mismatches.push('target')
    if (a.placedMinutes !== placed) mismatches.push('placed')
    if (a.unscheduledMinutes !== unscheduled) mismatches.push('unscheduled')
    if (a.status !== status) mismatches.push('status')
    if (mismatches.length > 0) add('claim-mismatch', `${a.taskId}: ${mismatches.join(', ')} do not match the blocks`, { taskId: a.taskId })
  }

  // Candidate-level claims.
  for (let i = 0; i < placedNew.length; i++) {
    for (let j = i + 1; j < placedNew.length; j++) {
      const x = placedNew[i] as (typeof placedNew)[number]
      const y = placedNew[j] as (typeof placedNew)[number]
      if (x.taskId !== y.taskId && x.start < y.end && y.start < x.end) add('overlaps-new', `New blocks of ${x.taskId} and ${y.taskId} overlap`, { taskId: x.taskId })
      if (x.taskId === y.taskId && x.start < y.end && y.start < x.end) add('overlaps-new', `New blocks of ${x.taskId} overlap`, { taskId: x.taskId })
    }
  }
  const allocationFor = (id: Id) => accepted.find((x) => x.allocation.taskId === id)?.allocation
  const trulyComplete = [...eligible].every((id) => {
    const a = allocationFor(id)
    return a !== undefined && a.unscheduledMinutes === 0
  })
  if (candidate.complete !== trulyComplete) add('claim-mismatch', 'The complete flag does not match the allocations')
  const open = candidate.allocations.filter((a) => a.unscheduledMinutes > 0).map((a) => a.taskId)
  if (JSON.stringify([...open].sort()) !== JSON.stringify([...candidate.unscheduledTaskIds].sort())) add('claim-mismatch', 'The unscheduled task list does not match the allocations')
  if (candidate.coversAllOutstanding && outstanding.length > 0) add('claim-mismatch', 'The candidate claims to cover all outstanding work while expired or unselected tasks remain')

  return { valid: violations.length === 0, violations }
}
