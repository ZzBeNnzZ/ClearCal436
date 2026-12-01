import type { Id, TaskBlock } from '../../../core/model/types'

const blockMinutes = (b: TaskBlock) => Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000)

export function keptMinutes(blocks: readonly TaskBlock[], keep: ReadonlySet<Id>): number {
  return blocks.filter((b) => keep.has(b.id)).reduce((sum, b) => sum + blockMinutes(b), 0)
}
