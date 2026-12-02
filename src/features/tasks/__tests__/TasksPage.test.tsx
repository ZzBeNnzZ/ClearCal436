import { screen, within } from '@testing-library/react'
import { baseSnapshot } from '../../../test/builders'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { demoRepository, renderApp, TEST_ZONE } from '../../../test/render'

describe('AT-09 managing flexible tasks', () => {
  it('reviews the Today count, completes the earliest task and restores it with Undo', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    expect(await screen.findByRole('heading', { name: 'Flexible tasks needing a time: 4' })).toBeVisible()
    const review = screen.getByRole('link', { name: 'Review tasks' })
    review.focus()
    await user.keyboard('{Enter}')
    const titles = within(screen.getByRole('main')).getAllByRole('heading', { level: 3 })
    expect(titles.map((h) => h.textContent)).toEqual(['Grocery Shopping', 'Assignment', 'Study for a test', 'Gym'])
    const row = screen.getByRole('listitem', { name: 'Grocery Shopping' })
    within(row).getByRole('button', { name: 'Mark complete' }).focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('radio', { name: 'Completed (1)' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Today' }))
    expect(await screen.findByRole('heading', { name: 'Flexible tasks needing a time: 3' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('heading', { name: 'Flexible tasks needing a time: 4' })).toBeVisible()
  })

  it('opens the scheduled filter from a URL and preserves blocks when deletion is canceled', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-12-02' })
    await repository.reset('example')
    const { user } = renderApp({ repository, route: '/tasks?show=scheduled' })
    const row = await screen.findByRole('listitem', { name: 'Grocery run' })
    const remove = within(row).getByRole('button', { name: 'Delete' })
    remove.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Grocery run')
    await user.keyboard('{Escape}')
    expect(remove).toHaveFocus()
    expect(row).toBeVisible()
  })
})

describe('Tasks page creation lives in the global Add event button', () => {
  it('has no separate Flexible task button next to Generate schedules', async () => {
    renderApp({ repository: await demoRepository(), route: '/tasks' })
    expect(await screen.findByRole('button', { name: 'Generate schedules' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Flexible task$/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Add event' })).toBeInTheDocument()
  })

  it('shows empty-state messages without creation buttons on every filter', async () => {
    const empty = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30', initial: baseSnapshot() })
    const first = renderApp({ repository: empty, route: '/tasks' })
    expect(await screen.findByText('No flexible tasks yet.')).toBeVisible()
    expect(within(screen.getByRole('main')).queryByRole('button', { name: /^Add a/ })).not.toBeInTheDocument()
    first.unmount()
    const messages = { scheduled: 'No fully scheduled tasks.', completed: 'No completed tasks.' } as const
    for (const [show, text] of Object.entries(messages)) {
      const view = renderApp({ repository: await demoRepository(), route: `/tasks?show=${show}` })
      expect(await screen.findByText(text)).toBeVisible()
      expect(within(screen.getByRole('main')).queryByRole('button', { name: /^Add a/ })).not.toBeInTheDocument()
      view.unmount()
    }
  })
})
