import { screen, waitFor, within } from '@testing-library/react'
import { setDensity, setVisiblePriorities } from '../../../core/services/preferences'
import { LocalStorageRepository } from '../../../data/repository/LocalStorageRepository'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { FakeStorage } from '../../../test/fakeStorage'
import { must } from '../../../test/must'
import { renderApp, TEST_ZONE } from '../../../test/render'

const NOTICE = 'Focus Mode hides the sidebar, legend and free-time rows. Nothing is deleted.'

async function exampleIn(storage: FakeStorage) {
  const repository = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-12-02' })
  await repository.reset('example')
  // Detailed density and High-only filter before entering Focus Mode.
  let s = must(await repository.load())
  for (const cmd of [setDensity('detailed'), setVisiblePriorities(['high'])]) {
    const r = cmd(s)
    if (!r.ok) throw new Error('setup failed')
    s = await repository.commit(r.value, s.revision)
  }
  return repository
}

describe('AT-22 Focus Mode (FR-021)', () => {
  it('enters, survives a reload, and exit restores the previous density and filters without changing data', async () => {
    const storage = new FakeStorage()
    const repository = await exampleIn(storage)
    const before = must(await repository.load())
    const { user, unmount } = renderApp({ repository, route: '/focus' })
    await screen.findByRole('heading', { level: 1, name: 'Focus Mode' })
    await user.click(screen.getByRole('button', { name: 'Enter Focus Mode' }))
    expect(await screen.findByText(NOTICE)).toBeVisible()
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
    expect(within(screen.getByRole('banner')).getByRole('button', { name: /Exit Focus Mode/ })).toBeVisible()
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Accessibility settings' })).toBeVisible()
    const during = must(await repository.load())
    expect(during.preferences).toMatchObject({ focusMode: true, density: 'minimal' })
    unmount()

    const again = renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }), route: '/today' })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
    await again.user.click(within(screen.getByRole('banner')).getByRole('button', { name: /Exit Focus Mode/ }))
    await screen.findByRole('navigation', { name: 'Main' })
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    const after = must(await new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }).load())
    expect(after.preferences).toMatchObject({ focusMode: false, density: 'detailed', visiblePriorities: ['high'] })
    expect(after.preferences.focusRestore).toBeUndefined()
    expect([after.fixedEvents, after.flexibleTasks, after.taskBlocks, after.categories]).toEqual([before.fixedEvents, before.flexibleTasks, before.taskBlocks, before.categories])
    expect(screen.getByRole('radio', { name: 'Detailed' })).toBeChecked()
  })

  it('shows what is next and the important tasks', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-12-02' })
    await repository.reset('example')
    const { user } = renderApp({ repository, route: '/focus' })
    await user.click(await screen.findByRole('button', { name: 'Enter Focus Mode' }))
    const next = await screen.findByRole('region', { name: 'Next up' })
    expect(within(next).getAllByRole('button').length).toBeGreaterThan(0)
    const important = screen.getByRole('region', { name: 'Important tasks' })
    expect(within(important).getAllByRole('listitem').map((li) => li.querySelector('[data-task-title]')?.textContent)).toEqual([
      'Renew library book', 'Read chapter 5', 'Write lab report', 'Prepare presentation',
    ])
    expect(important).toHaveTextContent('Overdue')
    expect(important).toHaveTextContent('High priority')

    await user.click(screen.getByRole('link', { name: 'ClearCal, go to Today' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('list', { name: /^Schedule for/ })).toBeVisible()
    expect(screen.queryByText(/^Free ·/)).toBeNull()
  })

  it('explains Focus Mode before it is turned on', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-12-02' })
    await repository.reset('example')
    renderApp({ repository, route: '/focus' })
    await screen.findByRole('heading', { level: 1, name: 'Focus Mode' })
    expect(screen.getByText(/A calmer view with only what is next/)).toBeVisible()
    await waitFor(() => { expect(screen.getByRole('navigation', { name: 'Main' })).toBeVisible() })
  })
})
