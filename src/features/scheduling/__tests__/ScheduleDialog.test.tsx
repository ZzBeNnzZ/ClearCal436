import { act, screen, waitFor, within } from '@testing-library/react'
import { at, baseSnapshot, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import type { AppSnapshot, TimeWindow } from '../../../core/model/types'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { demoRepository, renderApp, TEST_ZONE } from '../../../test/render'
import { handleSchedulerRequest, type Scheduler, type SchedulerHandle, type SchedulerInput, type SchedulerOutput } from '..'

const win = (start: string, end: string): TimeWindow => ({ daysOfWeek: [3], startTime: start, endTime: end })
const task = (id: string, minutes: number, windows: TimeWindow[], over = {}) => makeTask(id, { title: id, durationMinutes: minutes, deadline: at('2026-12-02', '23:00'), preferredWindows: windows, ...over })

/** Runs the real engine in-process, a tick later, so loading states can be seen. */
const inProcess: Scheduler = {
  start(input) {
    let cancelled = false
    const promise = new Promise<SchedulerOutput>((resolve) => {
      setTimeout(() => { resolve(cancelled ? { ok: false, message: 'Cancelled', cancelled: true } : handleSchedulerRequest(input)) }, 0)
    })
    return { promise, cancel: () => { cancelled = true } }
  },
}

/** A scheduler whose replies the test releases by hand. */
function manualScheduler() {
  const calls: { input: SchedulerInput; cancelled: boolean; reply: (out?: SchedulerOutput) => void }[] = []
  const scheduler: Scheduler = {
    start(input) {
      let release: (out: SchedulerOutput) => void = () => undefined
      const promise = new Promise<SchedulerOutput>((resolve) => { release = resolve })
      const call = { input, cancelled: false, reply: (out?: SchedulerOutput) => { release(out ?? handleSchedulerRequest(input)) } }
      calls.push(call)
      const handle: SchedulerHandle = { promise, cancel: () => { call.cancelled = true } }
      return handle
    },
  }
  return { scheduler, calls }
}

/** A repository that can tell the store another tab saved. */
class NotifyingRepository extends MemoryRepository {
  private listeners = new Set<() => void>()
  override subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  notify() { this.listeners.forEach((l) => { l() }) }
}
function repositoryWith(snapshot: AppSnapshot) {
  return new NotifyingRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30', initial: snapshot })
}
/** Runs a change inside act and lets pending promises settle. */
const flush = (change: () => void) => act(() => { change(); return Promise.resolve() })
const open = async (user: ReturnType<typeof renderApp>['user']) => {
  await user.click(await screen.findByRole('button', { name: 'Generate schedules' }))
  return screen.getByRole('dialog', { name: 'Generate schedules' })
}
const blocksOf = async (repository: MemoryRepository) => (await repository.load())?.taskBlocks ?? []

describe('FR-011 Generate schedules on the Tasks page', () => {
  it('is disabled with an explanation when there is nothing to schedule', async () => {
    renderApp({ repository: repositoryWith(baseSnapshot()), route: '/tasks', scheduler: inProcess })
    const button = await screen.findByRole('button', { name: 'Generate schedules' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(/no flexible tasks/i)
  })

  it('is enabled when there is work, and the setup dialog shows what will be scheduled', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/tasks', scheduler: inProcess })
    const dialog = await open(user)
    // Wed 2 Dec 09:00: Assignment, Study and Gym are outstanding (120 + 180 + 180 minutes); Grocery is overdue.
    expect(dialog).toHaveTextContent('Outstanding flexible tasks: 3')
    expect(dialog).toHaveTextContent('Total remaining time: 8 hours')
    expect(dialog).toHaveTextContent('1 overdue task is not included')
    const keep = within(dialog).getByRole('radio', { name: 'Keep existing schedule' })
    const reorganize = within(dialog).getByRole('radio', { name: 'Reorganize flexible tasks' })
    expect(keep).toBeChecked()
    expect(reorganize).not.toBeChecked()
    expect(keep).toHaveAccessibleDescription(/exactly where it is/)
    expect(reorganize).toHaveAccessibleDescription(/move task blocks that start in the future/)
    expect(within(dialog).getByRole('link', { name: 'Review scheduling hours in Settings' })).toHaveAttribute('href', '/settings')
  })

  it('cancels with Escape and returns focus to the button', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/tasks', scheduler: inProcess })
    const button = await screen.findByRole('button', { name: 'Generate schedules' })
    await user.click(button)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button).toHaveFocus()
  })
})

describe('FR-011 FR-013 generate, compare, preview, apply and Undo (Keep)', () => {
  it('runs the whole workflow without changing the calendar until Apply', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/tasks', scheduler: inProcess })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))

    // Compare: validated options with the requested facts, and the overdue task named.
    const options = await within(dialog).findAllByRole('listitem', { name: /^Option \d/ })
    expect(options.length).toBeGreaterThan(0)
    expect(options.length).toBeLessThanOrEqual(5)
    const first = options[0] as HTMLElement
    expect(first).toHaveTextContent(/tasks? fully scheduled/)
    expect(first).toHaveTextContent(/Scheduled: /)
    expect(first).toHaveTextContent(/Not scheduled: /)
    expect(first).toHaveTextContent(/sessions? on \d+ days?/)
    expect(dialog).toHaveTextContent('Overdue and not scheduled: Grocery Shopping')
    expect(await blocksOf(repository)).toEqual([])

    // Preview shows proposed blocks next to existing commitments, and still changes nothing.
    await user.click(within(first).getByRole('button', { name: 'Preview option 1' }))
    expect(await within(dialog).findByRole('heading', { name: /^Preview option 1/ })).toBeVisible()
    expect(within(dialog).getAllByText('Proposed').length).toBeGreaterThanOrEqual(3)
    expect(dialog).toHaveTextContent(/Class|Job/)
    expect(dialog).toHaveTextContent('Nothing changes until you choose Apply schedule')
    expect(await blocksOf(repository)).toEqual([])

    // Back, then forward again.
    await user.click(within(dialog).getByRole('button', { name: 'Back' }))
    expect(await within(dialog).findByRole('heading', { name: /schedule options?/ })).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Preview option 1' }))

    // Apply: the dialog closes, the calendar is updated and Undo is offered.
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Apply schedule' }))
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
    expect(await screen.findByText(/Schedule applied:/)).toBeVisible()
    const applied = await blocksOf(repository)
    expect(applied.length).toBeGreaterThanOrEqual(3)
    expect(new Set(applied.map((b) => b.taskId))).toEqual(new Set(['demo-task-study', 'demo-task-gym', 'demo-task-assignment']))
    // The Tasks page already reflects it.
    expect(screen.getByRole('radio', { name: /Scheduled \(\d\)/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => { expect(await blocksOf(repository)).toEqual([]) })
  })

  it('Cancel on the compare and preview steps closes without changes', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/tasks', scheduler: inProcess })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    await within(dialog).findByRole('button', { name: 'Preview option 1' })
    await user.click(within(dialog).getByRole('button', { name: 'Preview option 1' }))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await blocksOf(repository)).toEqual([])
  })
})

describe('FR-013 Reorganize', () => {
  const crowded = () =>
    withItems(baseSnapshot(), {
      tasks: [task('Alpha', 120, [win('09:00', '13:00')]), task('Beta', 120, [win('09:00', '13:00')])],
      blocks: [makeBlock('blk', 'Alpha', at('2026-12-02', '10:00'), at('2026-12-02', '12:00'))],
    })

  it('shows moved and removed blocks, applies them as one change and Undo restores the original block', async () => {
    const repository = repositoryWith(crowded())
    const { user } = renderApp({ repository, route: '/tasks', scheduler: inProcess })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('radio', { name: 'Reorganize flexible tasks' }))
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    const options = await within(dialog).findAllByRole('listitem', { name: /^Option \d/ })
    expect(options.length).toBeGreaterThan(0)
    await user.click(within(options[0] as HTMLElement).getByRole('button', { name: 'Preview option 1' }))
    expect(await within(dialog).findByText(/Changes to existing blocks: 0 kept, 1 moved, 0 replaced, 1 new/)).toBeVisible()
    expect(within(dialog).getByText('Will be removed')).toBeVisible()
    expect(within(dialog).getByText(/^Moved from/)).toBeVisible()
    expect((await blocksOf(repository)).map((b) => b.id)).toEqual(['blk'])

    await user.click(within(dialog).getByRole('button', { name: 'Apply schedule' }))
    await waitFor(async () => { expect((await blocksOf(repository)).some((b) => b.id === 'blk')).toBe(false) })
    const after = await blocksOf(repository)
    expect(after.filter((b) => b.taskId === 'Alpha')).toHaveLength(1)
    expect(after.filter((b) => b.taskId === 'Beta')).toHaveLength(1)

    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(async () => { expect((await blocksOf(repository)).map((b) => b.id)).toEqual(['blk']) })
  })
})

describe('FR-011 AT-38 partial results and empty results', () => {
  it('labels partial schedules and states that the shortfall is proven', async () => {
    const s = withItems(baseSnapshot(), { tasks: [task('Alpha', 240, [win('09:00', '13:00')]), task('Beta', 240, [win('09:00', '13:00')])] })
    const { user } = renderApp({ repository: repositoryWith(s), route: '/tasks', scheduler: inProcess })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    await within(dialog).findAllByRole('listitem', { name: /^Option \d/ })
    expect(dialog).toHaveTextContent('Not everything can fit. ClearCal proved this')
    expect(within(dialog).getAllByText('Partial schedule').length).toBeGreaterThan(0)
    expect(dialog).toHaveTextContent(/Not scheduled: (Alpha|Beta) \(240 min\)/)
  })

  it('shows a simple empty result with the proven reason when no schedule is possible', async () => {
    const s = withItems(baseSnapshot(), { tasks: [task('Huge', 300, [win('09:00', '11:00')])] })
    const { user } = renderApp({ repository: repositoryWith(s), route: '/tasks', scheduler: inProcess })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    expect(await within(dialog).findByRole('heading', { name: 'No schedule to show' })).toBeVisible()
    expect(dialog).toHaveTextContent('No schedule is possible')
    expect(within(dialog).queryByRole('button', { name: /Preview option/ })).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Back' }))
    expect(within(dialog).getByRole('radio', { name: 'Keep existing schedule' })).toBeInTheDocument()
  })

  it('does not call an unfinished search proof of impossibility', async () => {
    const s = withItems(baseSnapshot(), { tasks: [task('Alpha', 60, [win('09:00', '13:00')])] })
    const { scheduler, calls } = manualScheduler()
    const { user } = renderApp({ repository: repositoryWith(s), route: '/tasks', scheduler })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    const input = (calls[0] as (typeof calls)[number]).input
    const out = handleSchedulerRequest(input)
    if (!out.ok) throw new Error('unexpected')
    // A reply whose search ended without a result and without proof.
    const unknown = { ...out.proposal, candidates: [], kind: 'none-found' as const, tier: 'none' as const, status: 'unknown' as const, generation: { ...out.proposal.generation, analysis: { ...out.proposal.generation.analysis, status: 'unknown' as const }, search: { ...out.proposal.generation.search, limitReached: true } } }
    await flush(() => { calls[0]?.reply({ ok: true, proposal: unknown }) })
    expect(await within(dialog).findByText(/does not prove that none exists/)).toBeVisible()
    expect(dialog).not.toHaveTextContent('proved this')
  })
})

describe('FR-011 background generation: loading, cancellation and errors', () => {
  const snapshot = () => withItems(baseSnapshot(), { tasks: [task('Alpha', 60, [win('09:00', '13:00')])] })

  it('shows an accessible loading state and cancels it, ignoring the late reply', async () => {
    const { scheduler, calls } = manualScheduler()
    const { user } = renderApp({ repository: repositoryWith(snapshot()), route: '/tasks', scheduler })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    expect(within(dialog).getByRole('status')).toHaveTextContent(/Looking for schedules/)
    expect(within(dialog).getByRole('heading', { name: 'Generating schedules' })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(calls[0]?.cancelled).toBe(true)
    expect(within(dialog).getByRole('radio', { name: 'Keep existing schedule' })).toBeInTheDocument()
    await flush(() => { calls[0]?.reply() })
    expect(within(dialog).queryByRole('listitem', { name: /^Option/ })).toBeNull()
    expect(within(dialog).getByRole('button', { name: 'Generate schedules' })).toBeInTheDocument()
  })

  it('ignores the reply of an obsolete request when a newer one was started', async () => {
    const { scheduler, calls } = manualScheduler()
    const { user } = renderApp({ repository: repositoryWith(snapshot()), route: '/tasks', scheduler })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await user.click(within(dialog).getByRole('radio', { name: 'Reorganize flexible tasks' }))
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    expect(calls).toHaveLength(2)
    await flush(() => { calls[0]?.reply() })
    expect(within(dialog).getByRole('status')).toBeVisible()
    await flush(() => { calls[1]?.reply() })
    expect(await within(dialog).findByRole('button', { name: 'Preview option 1' })).toBeVisible()
    expect(calls[1]?.input.request.mode).toBe('reorganize')
  })

  it('closing the dialog stops the request', async () => {
    const { scheduler, calls } = manualScheduler()
    const { user } = renderApp({ repository: repositoryWith(snapshot()), route: '/tasks', scheduler })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    await user.keyboard('{Escape}')
    expect(calls[0]?.cancelled).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows an error with a way to try again', async () => {
    const { scheduler, calls } = manualScheduler()
    const { user } = renderApp({ repository: repositoryWith(snapshot()), route: '/tasks', scheduler })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    await flush(() => { calls[0]?.reply({ ok: false, message: 'Schedule generation stopped unexpectedly. Your calendar is unchanged.' }) })
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('stopped unexpectedly')
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules again' }))
    await flush(() => { calls[1]?.reply() })
    expect(await within(dialog).findByRole('button', { name: 'Preview option 1' })).toBeVisible()
  })
})

describe('FR-013 stale and invalid plans', () => {
  it('refuses to apply after the calendar changed, explains why and regenerates on request', async () => {
    const s = withItems(baseSnapshot(), { tasks: [task('Alpha', 60, [win('09:00', '13:00')])] })
    const repository = repositoryWith(s)
    const { user } = renderApp({ repository, route: '/tasks', scheduler: inProcess })
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    await user.click(await within(dialog).findByRole('button', { name: 'Preview option 1' }))
    await within(dialog).findByRole('heading', { name: /^Preview option 1/ })

    // Another window saves an event that takes the whole morning.
    const loaded = (await repository.load()) as AppSnapshot
    await repository.commit(withItems(loaded, { events: [makeEvent('x', { start: at('2026-12-02', '09:00'), end: at('2026-12-02', '13:00') })] }), loaded.revision)
    await flush(() => { repository.notify() })
    await waitFor(() => { expect(within(dialog).getByRole('button', { name: 'Apply schedule' })).toBeEnabled() })
    await user.click(within(dialog).getByRole('button', { name: 'Apply schedule' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/calendar changed/i)
    expect(await blocksOf(repository)).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules again' }))
    // The morning is now taken, so there is nothing to offer, and the message says so.
    expect(await within(dialog).findByRole('heading', { name: 'No schedule to show' })).toBeVisible()
  })
})
