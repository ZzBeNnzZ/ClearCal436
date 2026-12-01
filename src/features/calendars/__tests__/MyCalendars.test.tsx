import { screen, waitFor, within } from '@testing-library/react'
import { demoRepository, renderApp } from '../../../test/render'

describe('AT-04 calendar visibility', () => {
  it('hides a calendar without deleting its events', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    const section = screen.getByRole('region', { name: 'My calendars' })
    const work = within(section).getByRole('checkbox', { name: /Work/ })
    expect(work).toBeChecked()
    await user.click(work)
    await waitFor(() => {
      expect(work).not.toBeChecked()
    })
    const saved = await repository.load()
    expect(saved?.preferences.visibleCalendarIds).not.toContain('demo-cal-work')
    expect(saved?.fixedEvents.some((e) => e.title === 'Job')).toBe(true)
  })

  it('opens the Add event dialog from the header', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(screen.getByRole('button', { name: 'Add event' }))
    expect(screen.getByRole('dialog', { name: 'Add event' })).toBeInTheDocument()
  })
})
