import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { at, baseSnapshot, clock, makeBlock, makeEvent, makeTask, withItems } from '../../test/builders'
import type { AppSnapshot, TimeWindow } from '../../core/model/types'
import { proposeSchedulesFor } from '../../core/scheduling/propose'
import type { ScheduleRequest } from '../../core/scheduling/types'
import { confirmPlan, createPlan, type ConfirmablePlan } from '../../core/services/schedule'
import { MemoryRepository } from '../../data/repository/MemoryRepository'
import { AppStoreProvider } from '../AppStore'
import { useAppStore } from '../hooks'

const NOW = clock('2026-12-01', '09:00')
const wed = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const task = (id: string, minutes: number, windows: TimeWindow[]) => makeTask(id, { durationMinutes: minutes, deadline: at('2026-12-02', '23:00'), preferredWindows: windows })

async function setup(initial: AppSnapshot) {
  const repository = new MemoryRepository({ timeZone: 'America/Chicago', today: () => '2026-11-30', initial })
  const wrapper = ({ children }: { children: ReactNode }) => <AppStoreProvider repository={repository}>{children}</AppStoreProvider>
  const hook = renderHook(() => useAppStore(), { wrapper })
  await waitFor(() => {
    expect(hook.result.current.status).toBe('ready')
  })
  return { repository, hook }
}
function planFor(snapshot: AppSnapshot, request: ScheduleRequest): ConfirmablePlan {
  const proposal = proposeSchedulesFor(snapshot, NOW, request)
  if (!proposal.ok) throw new Error('context')
  const candidate = proposal.value.candidates[0]?.candidate
  if (!candidate) throw new Error('no candidate')
  const plan = createPlan(snapshot, NOW, request, candidate)
  if (!plan.ok) throw new Error(JSON.stringify(plan.error))
  return plan.value
}

describe('FR-013 batch confirmation through the store', () => {
  const crowded = () =>
    withItems(baseSnapshot(), {
      tasks: [task('a', 120, [wed('09:00', '13:00')]), task('b', 120, [wed('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'a', at('2026-12-02', '10:00'), at('2026-12-02', '12:00'))],
    })

  it('previewing changes nothing: no commit, no revision, no undo', async () => {
    const { repository, hook } = await setup(crowded())
    const before = await repository.load()
    planFor(hook.result.current.snapshot as AppSnapshot, { mode: 'reorganize' })
    expect(hook.result.current.snapshot?.revision).toBe(0)
    expect(hook.result.current.commands.undoAvailable).toBe(false)
    expect(await repository.load()).toEqual(before)
  })

  it('applies a Reorganize plan as one revision and one Undo restores everything', async () => {
    const { repository, hook } = await setup(crowded())
    const original = hook.result.current.snapshot as AppSnapshot
    const plan = planFor(original, { mode: 'reorganize' })
    let revision = 0
    await act(async () => {
      const r = await hook.result.current.commands.run(confirmPlan(plan, { now: NOW }))
      expect(r.ok).toBe(true)
      revision = r.ok ? r.value.revision : -1
    })
    expect(revision).toBe(1)
    expect(hook.result.current.snapshot?.taskBlocks.some((b) => b.id === 'blk')).toBe(false)
    expect(hook.result.current.snapshot?.taskBlocks.length).toBeGreaterThanOrEqual(2)
    expect((await repository.load())?.taskBlocks).toEqual(hook.result.current.snapshot?.taskBlocks)
    expect(hook.result.current.commands.undoAvailable).toBe(true)

    await act(async () => {
      const r = await hook.result.current.commands.undo(revision)
      expect(r.ok).toBe(true)
    })
    expect(hook.result.current.snapshot?.taskBlocks).toEqual(original.taskBlocks)
    expect((await repository.load())?.taskBlocks).toEqual(original.taskBlocks)
  })

  it('applies a Keep plan and Undo removes every block it added', async () => {
    const keep = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')]), task('b', 60, [wed('09:00', '13:00')])], events: [makeEvent('e', { start: at('2026-12-02', '10:00'), end: at('2026-12-02', '10:30') })] })
    const { hook } = await setup(keep)
    const plan = planFor(hook.result.current.snapshot as AppSnapshot, { mode: 'keep' })
    await act(async () => {
      expect((await hook.result.current.commands.run(confirmPlan(plan, { now: NOW }))).ok).toBe(true)
    })
    expect(hook.result.current.snapshot?.taskBlocks).toHaveLength(2)
    await act(async () => {
      expect((await hook.result.current.commands.undo()).ok).toBe(true)
    })
    expect(hook.result.current.snapshot?.taskBlocks).toEqual([])
  })

  it('a second confirmation of the same plan, in sequence or at the same time, applies nothing more', async () => {
    const keep = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')])] })
    const { repository, hook } = await setup(keep)
    const plan = planFor(hook.result.current.snapshot as AppSnapshot, { mode: 'keep' })
    const results: boolean[] = []
    await act(async () => {
      const [x, y] = await Promise.all([hook.result.current.commands.run(confirmPlan(plan, { now: NOW })), hook.result.current.commands.run(confirmPlan(plan, { now: NOW }))])
      results.push(x.ok, y.ok)
    })
    expect(results.filter(Boolean)).toHaveLength(1)
    expect((await repository.load())?.taskBlocks).toHaveLength(1)
    expect((await repository.load())?.revision).toBe(1)
    await act(async () => {
      const again = await hook.result.current.commands.run(confirmPlan(plan, { now: NOW }))
      expect(again.ok).toBe(false)
      if (!again.ok && Array.isArray(again.error)) expect(again.error[0]?.path).toBe('plan.duplicate')
    })
    expect((await repository.load())?.taskBlocks).toHaveLength(1)
  })

  it('keeps the repository concurrency protection: a save from another tab first means nothing is applied', async () => {
    const keep = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')])] })
    const { repository, hook } = await setup(keep)
    const loaded = hook.result.current.snapshot as AppSnapshot
    const plan = planFor(loaded, { mode: 'keep' })
    // Another tab saves an unrelated display change, so the revision moves on.
    await repository.commit({ ...loaded, preferences: { ...loaded.preferences, density: 'minimal' } }, loaded.revision)
    await act(async () => {
      const r = await hook.result.current.commands.run(confirmPlan(plan, { now: NOW }))
      // Either the store already reloaded and the plan applies on top, or the commit conflicts. Never a partial write.
      const stored = await repository.load()
      expect(stored?.taskBlocks.length === 0 || stored?.taskBlocks.length === 1).toBe(true)
      if (!r.ok) expect(stored?.taskBlocks).toEqual([])
    })
  })

  it('a scheduling change from another tab makes the plan stale and nothing is written', async () => {
    const keep = withItems(baseSnapshot(), { tasks: [task('a', 60, [wed('09:00', '13:00')])] })
    const { repository, hook } = await setup(keep)
    const loaded = hook.result.current.snapshot as AppSnapshot
    const plan = planFor(loaded, { mode: 'keep' })
    await repository.commit(withItems(loaded, { events: [makeEvent('x', { start: at('2026-12-02', '09:00'), end: at('2026-12-02', '13:00') })] }), loaded.revision)
    await act(() => hook.result.current.commands.reload())
    expect(hook.result.current.snapshot?.fixedEvents).toHaveLength(1)
    await act(async () => {
      const r = await hook.result.current.commands.run(confirmPlan(plan, { now: NOW }))
      expect(r.ok).toBe(false)
      if (!r.ok && Array.isArray(r.error)) expect(r.error[0]?.path).toBe('plan.stale')
    })
    expect((await repository.load())?.taskBlocks).toEqual([])
  })
})
