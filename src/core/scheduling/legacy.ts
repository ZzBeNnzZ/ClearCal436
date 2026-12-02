import type { Id, TaskBlock } from '../model/types'
import { overlapsAny, containsInterval } from './occupancy'
import { isOnGrid } from './grid'
import { mergeIntervals, type Interval } from '../time/intervals'
import type { SchedulingContext } from './types'

export type PinReason = 'off-grid' | 'invalid-position' | 'overlaps-other-block'

export interface PinnedBlock {
  block: TaskBlock
  reason: PinReason
}

export interface LegacyClassification {
  /** Movable blocks at valid positions, per task. These may be kept as they are or replaced. */
  valid: Map<Id, TaskBlock[]>
  /** Blocks that are not valid placements (conflicts accepted earlier). They are retained as they are and flagged. */
  pinned: PinnedBlock[]
  pinnedIntervals: Interval[]
}

const span = (b: TaskBlock): Interval => ({ start: Date.parse(b.start), end: Date.parse(b.end) })

/**
 * Reorganize may move future blocks, but a block that is not a valid placement today (off the grid, outside the task's
 * windows or range, over busy time, or over another block) cannot be recreated by the engine. Such blocks are retained
 * unchanged and flagged instead of being repaired or dropped, so the engine never loses allocated work or introduces
 * a new conflict. Overlaps between movable blocks pin the later one in time order.
 */
export function classifyMovableBlocks(ctx: SchedulingContext): LegacyClassification {
  const byTask = new Map(ctx.tasks.map((t) => [t.task.id, t]))
  const sorted = [...ctx.movableBlocks].sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || (a.id < b.id ? -1 : 1))
  const pinned: PinnedBlock[] = []
  const accepted: TaskBlock[] = []
  let pinnedIntervals: Interval[] = []
  // Blocks pinned only because they overlap a movable block must not in turn pin that block.
  let hardPinned: Interval[] = []

  for (const block of sorted) {
    const iv = span(block)
    const task = byTask.get(block.taskId)
    let reason: PinReason | null = null
    if (!task || !(iv.end > iv.start) || !containsInterval(task.usable, iv)) reason = 'invalid-position'
    else if (!isOnGrid(iv.start)) reason = 'off-grid'
    else if (accepted.some((a) => span(a).start < iv.end && iv.start < span(a).end) || overlapsAny(pinnedIntervals, iv)) reason = 'overlaps-other-block'
    if (!isOnGrid(iv.start) && reason === 'invalid-position') reason = 'off-grid'
    if (reason) {
      pinned.push({ block, reason })
      pinnedIntervals = mergeIntervals([...pinnedIntervals, iv])
      if (reason !== 'overlaps-other-block') hardPinned = mergeIntervals([...hardPinned, iv])
    } else accepted.push(block)
  }

  // A block accepted early may overlap a block pinned later in time order for a hard reason.
  for (let changed = true; changed; ) {
    changed = false
    for (const block of [...accepted]) {
      if (overlapsAny(hardPinned, span(block))) {
        accepted.splice(accepted.indexOf(block), 1)
        pinned.push({ block, reason: 'overlaps-other-block' })
        pinnedIntervals = mergeIntervals([...pinnedIntervals, span(block)])
        changed = true
      }
    }
  }

  const valid = new Map<Id, TaskBlock[]>()
  for (const block of accepted) valid.set(block.taskId, [...(valid.get(block.taskId) ?? []), block])
  pinned.sort((a, b) => (a.block.id < b.block.id ? -1 : 1))
  return { valid, pinned, pinnedIntervals }
}
