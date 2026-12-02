import { screen, waitFor, within } from '@testing-library/react'
import { LocalStorageRepository } from '../../../data/repository/LocalStorageRepository'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { FakeStorage } from '../../../test/fakeStorage'
import { must } from '../../../test/must'
import { demoRepository, renderApp, TEST_ZONE } from '../../../test/render'

async function exampleRepository() {
  const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-12-02' })
  await repository.reset('example')
  return repository
}

async function openFilters(user: ReturnType<typeof renderApp>['user']) {
  await user.click(screen.getByText('Filters', { selector: 'summary' }))
}

describe('AT-16 week filter (month view)', () => {
  it('lists one checkbox per month row and hides only the cards of unchecked weeks', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/calendar/month?date=2026-12-01' })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    await openFilters(user)
    const weeks = screen.getByRole('group', { name: 'Weeks' })
    const boxes = within(weeks).getAllByRole('checkbox')
    expect(boxes.map((b) => b.closest('label')?.textContent)).toEqual([
      'Nov 29 – Dec 5', 'Dec 6 – Dec 12', 'Dec 13 – Dec 19', 'Dec 20 – Dec 26', 'Dec 27 – Jan 2',
    ])
    expect(boxes.every((b) => (b as HTMLInputElement).checked)).toBe(true)
    const grid = screen.getByRole('table')
    const dayButtons = () => within(grid).getAllByRole('button', { name: /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),/ })
    const before = dayButtons().length
    const rows = () => [...grid.querySelectorAll('tbody tr')] as HTMLElement[]
    const cardsIn = (row: HTMLElement) => within(row).queryAllByRole('button', { name: /category/ })
    expect(cardsIn(must(rows()[0])).length).toBeGreaterThan(0)
    await user.click(must(boxes[0]))
    await waitFor(() => { expect(cardsIn(must(rows()[0]))).toHaveLength(0) })
    expect(cardsIn(must(rows()[1])).length).toBeGreaterThan(0)
    expect(dayButtons()).toHaveLength(before)
    expect(within(grid).getByText('Hidden by week filter')).toBeVisible()
    const summary = screen.getByRole('region', { name: 'Active filters' })
    expect(summary).toHaveTextContent('Showing: Weeks of Dec 6 – Dec 12, Dec 13 – Dec 19, Dec 20 – Dec 26, Dec 27 – Jan 2')
    await user.click(within(summary).getByRole('button', { name: 'Reset filters' }))
    await waitFor(() => { expect(cardsIn(must(rows()[0])).length).toBeGreaterThan(0) })
    expect(screen.queryByRole('region', { name: 'Active filters' })).not.toBeInTheDocument()
  })

  it('shows six week checkboxes for a six-row month (August 2026)', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/calendar/month?date=2026-08-01' })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    await openFilters(user)
    expect(within(screen.getByRole('group', { name: 'Weeks' })).getAllByRole('checkbox')).toHaveLength(6)
  })
})

describe('AT-17 priority filter', () => {
  it('shows only high-priority items with an exact summary, then resets', async () => {
    const { user } = renderApp({ repository: await exampleRepository(), route: '/calendar/week?date=2026-12-02' })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    await openFilters(user)
    const group = screen.getByRole('group', { name: 'Priority' })
    const all = within(group).getByRole('checkbox', { name: 'All priorities' })
    expect(all).toBeChecked()
    await user.click(all)
    expect(within(group).getByRole('checkbox', { name: 'High' })).not.toBeChecked()
    await user.click(within(group).getByRole('checkbox', { name: 'High' }))
    await waitFor(() => { expect(screen.getByRole('region', { name: 'Active filters' })).toHaveTextContent('Showing: High priority') })
    expect(within(group).getByRole('checkbox', { name: 'All priorities' })).toBePartiallyChecked()
    expect(screen.queryByRole('button', { name: /Dentist appointment/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: /CSCE 436 · HCI.*High priority/ }).length).toBeGreaterThan(0)
    expect(screen.getByRole('region', { name: 'Active filters' })).toHaveTextContent(/\d+ items? hidden/)
  })

  it('says when filters hide every item on a day, instead of “Nothing scheduled”', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/today?date=2026-11-30' })
    await screen.findByRole('heading', { level: 1 })
    await openFilters(user)
    await user.click(within(screen.getByRole('group', { name: 'Priority' })).getByRole('checkbox', { name: 'All priorities' }))
    expect(await screen.findByText('All 3 items on this day are hidden by filters.')).toBeVisible()
    expect(screen.queryByText(/Nothing scheduled/)).toBeNull()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0] as HTMLElement)
    expect(await screen.findByRole('button', { name: /Club Meeting/ })).toBeVisible()
  })

  it('keeps filters after a reload (AT-20)', async () => {
    const storage = new FakeStorage()
    const first = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' })
    await first.reset('demo')
    const { user, unmount } = renderApp({ repository: first })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await openFilters(user)
    await user.click(within(screen.getByRole('group', { name: 'Priority' })).getByRole('checkbox', { name: 'Unlisted' }))
    await waitFor(() => { expect(screen.getByRole('region', { name: 'Active filters' })).toBeVisible() })
    unmount()
    renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }) })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('region', { name: 'Active filters' })).toHaveTextContent('Showing: High, Medium, Low priority')
  })
})
