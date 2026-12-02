import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import type { AppSnapshot } from '../../model/types'
import { buildContext } from '../context'
import { classifyMovableBlocks } from '../legacy'

const NOW = clock('2026-12-01', '09:00')
function classify(s: AppSnapshot) {
  const ctx = buildContext(s, NOW, { mode: 'reorganize' })
  if (!ctx.ok) throw new Error('context')
  return classifyMovableBlocks(ctx.value)
}
const wed = (start: string, end: string) => ({ daysOfWeek: [3], startTime: start, endTime: end })
const task = (id: string, over = {}) => makeTask(id, { durationMinutes: 120, deadline: at('2026-12-02', '23:00'), preferredWindows: [wed('09:00', '13:00')], ...over })
const blk = (id: string, taskId: string, a: string, b: string) => makeBlock(id, taskId, at('2026-12-02', a), at('2026-12-02', b))

describe('AT-37 legacy blocks: valid positions can move, invalid ones are retained and flagged', () => {
  it('treats blocks at valid positions as movable', () => {
    const c = classify(withItems(baseSnapshot(), { tasks: [task('t')], blocks: [blk('a', 't', '09:00', '10:00'), blk('b', 't', '11:00', '12:00')] }))
    expect(c.valid.get('t')?.map((b) => b.id)).toEqual(['a', 'b'])
    expect(c.pinned).toEqual([])
  })

  it('pins a block that overlaps a fixed event', () => {
    const s = withItems(baseSnapshot(), { tasks: [task('t')], blocks: [blk('a', 't', '09:00', '11:00')], events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:30') })] })
    const c = classify(s)
    expect(c.pinned.map((p) => [p.block.id, p.reason])).toEqual([['a', 'invalid-position']])
    expect(c.valid.get('t') ?? []).toEqual([])
    expect(c.pinnedIntervals).toHaveLength(1)
  })

  it('pins blocks outside the task windows, after the deadline, and off the grid', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [task('t', { deadline: at('2026-12-02', '12:00') })],
      blocks: [blk('outside', 't', '14:00', '15:00'), blk('late', 't', '11:30', '12:30'), makeBlock('odd', 't', at('2026-12-02', '09:10'), at('2026-12-02', '10:10'))],
    })
    const c = classify(s)
    expect(c.pinned.map((p) => [p.block.id, p.reason]).sort()).toEqual([['late', 'invalid-position'], ['odd', 'off-grid'], ['outside', 'invalid-position']])
  })

  it('pins the later of two blocks that overlap each other, keeping the earlier one movable', () => {
    const c = classify(withItems(baseSnapshot(), { tasks: [task('a'), task('b')], blocks: [blk('x', 'a', '09:00', '11:00'), blk('y', 'b', '10:00', '12:00')] }))
    expect(c.valid.get('a')?.map((b) => b.id)).toEqual(['x'])
    expect(c.pinned.map((p) => [p.block.id, p.reason])).toEqual([['y', 'overlaps-other-block']])
  })

  it('pins a movable block that overlaps a block pinned for another reason', () => {
    const s = withItems(baseSnapshot(), {
      tasks: [task('a'), task('b')],
      blocks: [blk('early', 'a', '09:00', '10:00'), blk('bad', 'b', '09:30', '10:30')],
      events: [makeEvent('e', { start: at('2026-12-02', '10:15'), end: at('2026-12-02', '10:20') })],
    })
    const c = classify(s)
    expect(c.pinned.map((p) => [p.block.id, p.reason]).sort()).toEqual([['bad', 'invalid-position'], ['early', 'overlaps-other-block']])
    expect(c.valid.get('a') ?? []).toEqual([])
  })

  it('is empty in Keep mode', () => {
    const ctx = buildContext(withItems(baseSnapshot(), { tasks: [task('t')], blocks: [blk('a', 't', '09:00', '10:00')] }), NOW, { mode: 'keep' })
    if (!ctx.ok) throw new Error('context')
    expect(classifyMovableBlocks(ctx.value)).toMatchObject({ pinned: [], pinnedIntervals: [] })
  })
})
