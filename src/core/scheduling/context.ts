import type { AppSnapshot, FlexibleTask, Id, TaskBlock } from '../model/types'
import { checkedBusyIntervals } from '../schedule/busy'
import { err, ok, type Result } from '../services/result'
import { durationMinutes, type Interval } from '../time/intervals'
import { horizonCapMs, taskUsableIntervals, taskUsableRange } from './availability'
import { SCHEDULING } from './constants'
import { alignedRuns, alignUp } from './grid'
import type { ConfigIssue, ContextError, ContextOptions, EligibleTask, ExcludedTask, ScheduleRequest, SchedulingContext } from './types'

const blockMinutes = (b: TaskBlock) => durationMinutes({ start: Date.parse(b.start), end: Date.parse(b.end) })
const sum = (blocks: readonly TaskBlock[]) => blocks.reduce((total, b) => total + blockMinutes(b), 0)
const byId = <T extends { id: Id }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Session bounds that can never be satisfied (the need-below-minimum exception means one session of exactly the need). */
function configIssueOf(task: FlexibleTask, need: number, min: number): ConfigIssue | undefined {
  const max = task.maxSessionMinutes
  if (max === undefined) return undefined
  if (!task.allowSplit) return max < need ? 'max-below-need' : undefined
  return need >= min && max < min ? 'min-exceeds-max' : undefined
}

/**
 * Prepare everything the engine needs from a snapshot and a clock: which tasks are eligible, how much each still needs
 * (counting existing blocks as previously allocated, never as completed), which blocks may move, all busy time (hidden
 * calendars included) and each task's usable time. Pure: reads the snapshot, writes nothing.
 */
export function buildContext(
  s: AppSnapshot,
  now: Date,
  request: ScheduleRequest,
  options: ContextOptions = {},
): Result<SchedulingContext, ContextError> {
  const nowMs = now.getTime()
  const nowRounded = alignUp(nowMs)
  const zone = s.preferences.timeZone
  const requested = request.taskIds ? new Set(request.taskIds) : null
  const known = new Set(s.flexibleTasks.map((t) => t.id))
  const unknownTaskIds = request.taskIds ? [...new Set(request.taskIds)].filter((id) => !known.has(id)).sort() : []

  const blocksByTask = new Map<Id, TaskBlock[]>()
  for (const block of s.taskBlocks) {
    const list = blocksByTask.get(block.taskId)
    if (list) list.push(block)
    else blocksByTask.set(block.taskId, [block])
  }

  const excluded: ExcludedTask[] = []
  type Draft = { task: FlexibleTask; preserved: TaskBlock[]; movable: TaskBlock[]; need: number }
  const drafts: Draft[] = []
  for (const task of [...s.flexibleTasks].sort(byId)) {
    if (requested && !requested.has(task.id)) {
      excluded.push({ taskId: task.id, reason: 'not-selected' })
      continue
    }
    if (task.completedAt !== undefined) {
      excluded.push({ taskId: task.id, reason: 'completed' })
      continue
    }
    if (Date.parse(task.deadline) <= nowMs) {
      excluded.push({ taskId: task.id, reason: 'deadline-passed' })
      continue
    }
    const blocks = blocksByTask.get(task.id) ?? []
    const movable = request.mode === 'reorganize' ? blocks.filter((b) => Date.parse(b.start) >= nowRounded) : []
    const movableIds = new Set(movable.map((b) => b.id))
    const preserved = blocks.filter((b) => !movableIds.has(b.id))
    const need = Math.max(0, task.durationMinutes - sum(preserved))
    if (need === 0 && movable.length === 0) {
      excluded.push({ taskId: task.id, reason: 'nothing-remaining' })
      continue
    }
    drafts.push({ task, preserved, movable, need })
  }

  if (drafts.length > SCHEDULING.maxEligibleTasks) {
    return err({ code: 'too-many-tasks', count: drafts.length, max: SCHEDULING.maxEligibleTasks })
  }

  const cap = horizonCapMs(nowMs, zone)
  const latestDeadline = drafts.reduce((latest, d) => Math.max(latest, Date.parse(d.task.deadline)), 0)
  const horizonEnd = drafts.length === 0 ? nowRounded : Math.min(latestDeadline, cap)
  const range: Interval = { start: nowRounded, end: Math.max(horizonEnd, nowRounded) }

  const movableBlocks = drafts.flatMap((d) => d.movable).sort(byId)
  const movableIds = new Set(movableBlocks.map((b) => b.id))
  const preservedBlocks = s.taskBlocks.filter((b) => !movableIds.has(b.id))

  let busy: Interval[] = []
  if (range.end > range.start) {
    const checked = checkedBusyIntervals(
      s,
      { start: new Date(range.start).toISOString(), end: new Date(range.end).toISOString() },
      { excludeBlockIds: movableIds, ...(options.maxOccurrences === undefined ? {} : { maxOccurrences: options.maxOccurrences }) },
    )
    if (checked.truncatedEventIds.length > 0) return err({ code: 'incomplete-busy-time', eventIds: [...checked.truncatedEventIds].sort() })
    busy = checked.intervals
  }

  const tasks: EligibleTask[] = drafts.map(({ task, preserved, movable, need }) => {
    const preservedMinutes = sum(preserved)
    const movableMinutes = sum(movable)
    const minSession = task.minSessionMinutes ?? SCHEDULING.defaultMinSessionMinutes
    const usable = taskUsableIntervals(task, s.preferences, range, busy)
    const eligible: EligibleTask = {
      task,
      needMinutes: need,
      preservedMinutes,
      movableBlocks: [...movable].sort(byId),
      movableMinutes,
      targetMinutes: Math.max(need, movableMinutes),
      minutesBefore: preservedMinutes + movableMinutes,
      minSession,
      window: taskUsableRange(task, range.start, range.end),
      usable,
      startable: alignedRuns(usable),
      beyondHorizon: Date.parse(task.deadline) > cap,
    }
    if (task.maxSessionMinutes !== undefined) eligible.maxSession = task.maxSessionMinutes
    const issue = configIssueOf(task, need, minSession)
    if (issue) eligible.configIssue = issue
    return eligible
  })

  return ok({
    mode: request.mode,
    timeZone: zone,
    now: nowMs,
    nowRounded,
    horizon: { start: range.start, end: range.end, capped: drafts.some((d) => Date.parse(d.task.deadline) > cap) },
    tasks,
    excluded,
    unknownTaskIds,
    busy,
    preservedBlocks,
    movableBlocks,
  })
}

export type { ContextError, SchedulingContext } from './types'
