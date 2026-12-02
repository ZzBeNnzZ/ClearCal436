import { screen, within } from '@testing-library/react'
import { CorruptSnapshotError, StorageUnavailableError } from '../../../data/repository/errors'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { TEST_ZONE, demoRepository, renderApp } from '../../../test/render'

describe('AT-24 workspace setup', () => {
  it('offers a blank or sample start on first launch', async () => {
    const { user } = renderApp({ repository: new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30' }) })
    await screen.findByRole('heading', { level: 1, name: 'Welcome to ClearCal' })
    await user.click(screen.getByRole('button', { name: 'Load the sample week' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    const calendars = screen.getByRole('region', { name: 'My calendars' })
    expect(within(calendars).getAllByRole('checkbox')).toHaveLength(6)
  })

  it('starts blank with no calendars', async () => {
    const { user } = renderApp({ repository: new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30' }) })
    await user.click(await screen.findByRole('button', { name: 'Start with an empty calendar' }))
    const calendars = await screen.findByRole('region', { name: 'My calendars' })
    expect(within(calendars).getByText('No calendars yet.')).toBeInTheDocument()
  })

  it('resets to empty only after confirmation, and Cancel changes nothing', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/settings' })
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    const revision = (await repository.load())?.revision

    await user.click(screen.getByRole('button', { name: 'Reset to empty' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Reset to an empty calendar?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect((await repository.load())?.revision).toBe(revision)

    await user.click(screen.getByRole('button', { name: 'Reset to empty' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reset to empty' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(within(screen.getByRole('region', { name: 'My calendars' })).getByText('No calendars yet.')).toBeInTheDocument()
  })

  it('resets to the sample week after confirmation', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30' })
    await repository.reset('empty')
    const { user } = renderApp({ repository, route: '/settings' })
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    await user.click(screen.getByRole('button', { name: 'Reset to sample week' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reset to sample week' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(within(screen.getByRole('region', { name: 'My calendars' })).getAllByRole('checkbox')).toHaveLength(6)
  })
})

describe('AT-21 storage recovery', () => {
  it('offers to download damaged data and never overwrites it automatically', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30' })
    repository.load = () => Promise.reject(new CorruptSnapshotError('{bad', []))
    const commit = vi.spyOn(repository, 'commit')
    renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Your saved calendar could not be read' })
    expect(screen.getByRole('button', { name: 'Download the damaged data' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start over' })).toBeInTheDocument()
    expect(commit).not.toHaveBeenCalled()
  })

  it('lets the user continue without saving when storage is blocked', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30' })
    repository.load = () => Promise.reject(new StorageUnavailableError())
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'ClearCal cannot save in this browser' })
    await user.click(screen.getByRole('button', { name: 'Continue without saving' }))
    await screen.findByRole('heading', { level: 1, name: 'Welcome to ClearCal' })
    await user.click(screen.getByRole('button', { name: 'Load the sample week' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })
})
