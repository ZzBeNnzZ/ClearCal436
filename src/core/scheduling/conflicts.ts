import type { AgendaItem } from '../agenda/items'
import type { AppSnapshot, Id } from '../model/types'
import { busyItems } from '../schedule/busy'
import { compareBlocks } from '../schedule/taskStatus'
import { overlaps } from '../time/intervals'

export interface BlockConflict {
  blockId: Id
  taskId: Id
  /** The busy commitments or other tasks' blocks that now overlap this block. */
  with: AgendaItem[]
}

/**
 * Accepted blocks that are not over yet and overlap busy time (SPEC §4.3). Read-only: nothing is moved
 * automatically; the user decides whether to find a new time.
 */
export function findBlockConflicts(s: AppSnapshot, now: Date): BlockConflict[] {
  const open = new Set(s.flexibleTasks.filter((t) => !t.completedAt).map((t) => t.id))
  const conflicts: BlockConflict[] = []
  for (const block of [...s.taskBlocks].sort(compareBlocks)) {
    if (!open.has(block.taskId) || Date.parse(block.end) <= now.getTime()) continue
    const interval = { start: Date.parse(block.start), end: Date.parse(block.end) }
    const hits = busyItems(s, block, { excludeTaskId: block.taskId })
      .filter((item) => overlaps(interval, { start: Date.parse(item.start), end: Date.parse(item.end) }))
    if (hits.length > 0) conflicts.push({ blockId: block.id, taskId: block.taskId, with: hits })
  }
  return conflicts
}
