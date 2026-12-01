import { screen, within } from '@testing-library/react'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { TEST_ZONE, demoRepository, renderApp } from '../../../test/render'

const today = () => '2026-12-02'

describe('AT-34 example data workspace', () => {
  it('starts with example data from the welcome screen', async () => {
    const { user } = renderApp({ repository: new MemoryRepository({ timeZone: TEST_ZONE, today }) })
    await user.click(await screen.findByRole('button', { name: 'Explore with example data' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(within(screen.getByRole('region', { name: 'My calendars' })).getAllByRole('checkbox')).toHaveLength(7)
    expect(screen.getByRole('button', { name: /Team standup/ })).toBeInTheDocument()
  })

  it('resets to example data from Settings after confirmation', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/settings' })
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    await user.click(screen.getByRole('button', { name: 'Reset to example data' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Reset to example data?' })
    await user.click(within(dialog).getByRole('button', { name: 'Reset to example data' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect((await repository.load())?.calendars.some((c) => c.name === 'Holidays')).toBe(true)
  })
})
