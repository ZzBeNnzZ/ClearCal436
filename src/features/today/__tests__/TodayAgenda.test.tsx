import { screen, waitFor, within } from '@testing-library/react'
import { demoRepository, renderApp } from '../../../test/render'

const MONDAY_6AM = new Date('2026-11-30T12:00:00.000Z')

describe('AT-02 Today agenda', () => {
  it('lists Monday in time order with free gaps and a now marker', async () => {
    renderApp({ repository: await demoRepository(), now: MONDAY_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    const spine = screen.getByRole('list', { name: 'Schedule for Monday, November 30' })
    const rows = within(spine).getAllByRole('listitem')
    const describeRow = (r: HTMLElement) => (/^(Free|Now) ·/.test(r.textContent) ? r.textContent : within(r).getByRole('button').textContent)
    expect(rows.map(describeRow)).toEqual([
      'Now · 6:00 AM',
      'Free · 7:00 – 8:00 AM',
      expect.stringContaining('Class 1, 2'),
      'Free · 11:00 AM – 6:00 PM',
      expect.stringContaining('Club Meeting'),
      expect.stringContaining('Job'),
      'Free · 9:30 PM – 12:00 AM',
    ])
  })

  it('moves between days with the date navigator and back to today', async () => {
    const { user } = renderApp({ repository: await demoRepository(), now: MONDAY_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(screen.getByRole('button', { name: 'Next day' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tuesday, December 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Class 3, 4/ })).toBeInTheDocument()
    expect(screen.queryByText(/^Now ·/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Class 1, 2/ })).toHaveLength(1)
  })

  it('opens a date from the address', async () => {
    renderApp({ repository: await demoRepository(), now: MONDAY_6AM, route: '/today?date=2026-12-01' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Tuesday, December 1' })).toBeInTheDocument()
  })

  it('treats an invalid date in the address as today', async () => {
    renderApp({ repository: await demoRepository(), now: MONDAY_6AM, route: '/today?date=2026-02-30' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })

  it('offers to add an event on an empty day', async () => {
    const { user } = renderApp({ repository: await demoRepository(), now: MONDAY_6AM, route: '/today?date=2026-12-06' })
    await screen.findByText('Nothing scheduled for Sunday, December 6.')
    await user.click(screen.getByRole('button', { name: 'Add an event on Sunday, December 6' }))
    expect(screen.getByRole('dialog', { name: 'Add event' })).toBeInTheDocument()
  })

  it('opens event details from a card', async () => {
    const { user } = renderApp({ repository: await demoRepository(), now: MONDAY_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(screen.getByRole('button', { name: /Club Meeting/ }))
    const details = screen.getByRole('complementary', { name: 'Event details' })
    expect(details).toHaveTextContent('6:00 – 8:00 PM')
    await user.click(within(details).getByRole('button', { name: 'Close event details' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Club Meeting/ })).toHaveFocus()
    })
  })

  it('hides events of hidden calendars from the agenda', async () => {
    const { user } = renderApp({ repository: await demoRepository(), now: MONDAY_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(within(screen.getByRole('region', { name: 'My calendars' })).getByRole('checkbox', { name: /Work/ }))
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Job/ })).not.toBeInTheDocument()
    })
  })
})
