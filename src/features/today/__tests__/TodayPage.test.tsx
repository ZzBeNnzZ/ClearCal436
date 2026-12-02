import { screen, waitFor } from '@testing-library/react'
import { LocalStorageRepository } from '../../../data/repository/LocalStorageRepository'
import { FakeStorage } from '../../../test/fakeStorage'
import { TEST_ZONE, renderApp } from '../../../test/render'

describe('AT-15 / AT-21 density preference on Today', () => {
  it('persists the chosen density across a reload', async () => {
    const storage = new FakeStorage()
    const first = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' })
    await first.reset('demo')
    const { user, unmount } = renderApp({ repository: first })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('radio', { name: 'Minimal' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Detailed' }))
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Detailed' })).toBeChecked()
    })
    unmount()

    renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }) })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('radio', { name: 'Detailed' })).toBeChecked()
  })

  it('announces the density change', async () => {
    const storage = new FakeStorage()
    const repository = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' })
    await repository.reset('demo')
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(screen.getByRole('radio', { name: 'Balanced' }))
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Information density set to Balanced')
    })
  })
})

describe('AT-15 density levels (Phase 4)', () => {
  it('explains the density control and shows task status on Detailed block cards', async () => {
    const { buildDemoSnapshot } = await import('../../../data/fixtures/demoSchedule')
    const { MemoryRepository } = await import('../../../data/repository/MemoryRepository')
    const s = buildDemoSnapshot()
    s.preferences.density = 'detailed'
    s.taskBlocks.push({ id: 'b1', taskId: 'demo-task-study', start: '2026-12-02T17:00:00.000Z', end: '2026-12-02T18:00:00.000Z' })
    renderApp({ repository: new MemoryRepository({ timeZone: TEST_ZONE, initial: s }) })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('group', { name: 'Information density' })).toHaveAccessibleDescription('Changes how much each card shows. Nothing is deleted.')
    expect(screen.getByText('Partly scheduled · 2 hours left')).toBeVisible()
  })

  it('opens every detail from a Minimal card', async () => {
    const { MemoryRepository } = await import('../../../data/repository/MemoryRepository')
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-12-02' })
    await repository.reset('example')
    const { user } = renderApp({ repository, route: '/calendar/week?date=2026-12-02' })
    const card = await screen.findByRole('button', { name: /Dentist appointment/ })
    expect(screen.queryByText('Bring insurance card.')).not.toBeInTheDocument()
    await user.click(card)
    const dialog = screen.getByRole('dialog', { name: 'Dentist appointment' })
    expect(dialog).toHaveTextContent('Bring insurance card.')
    expect(dialog).toHaveTextContent('Smile Dental, 2nd floor')
    expect(dialog).toHaveTextContent('Medium priority')
  })
})
