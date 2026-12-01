import { screen, waitFor, within } from '@testing-library/react'
import { demoRepository, renderApp } from '../../test/render'
import { setViewportNarrow } from '../../test/setup'

async function ready() {
  return screen.findByRole('heading', { level: 1, name: 'Today' })
}

describe('AT-01 shell navigation', () => {
  it('reaches every destination from the main navigation without changing data', async () => {
    const repository = await demoRepository()
    const before = await repository.load()
    const { user } = renderApp({ repository })
    await ready()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const [link, heading] of [
      ['Calendar', 'Calendar'],
      ['Tasks', 'Tasks'],
      ['Focus Mode', 'Focus Mode'],
      ['Settings', 'Settings'],
      ['Today', 'Today'],
    ] as const) {
      await user.click(within(nav).getByRole('link', { name: link }))
      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
      expect(within(nav).getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
    }
    expect(await repository.load()).toEqual(before)
  })

  it('returns to Today from the ClearCal brand link', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/settings' })
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    await user.click(screen.getByRole('link', { name: 'ClearCal, go to Today' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })

  it('has one banner, a Main navigation, one main region, and a skip link first', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    await ready()
    expect(screen.getAllByRole('banner')).toHaveLength(1)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    await user.tab()
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus()
  })

  it('keeps the Accessibility settings entry in the header on every page (A11Y-014)', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    await ready()
    const banner = screen.getByRole('banner')
    expect(within(banner).getByRole('link', { name: 'Accessibility settings' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Tasks' }))
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Accessibility settings' })).toBeInTheDocument()
  })

  it('moves focus to the new page heading and updates the title on navigation', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    await ready()
    await user.click(screen.getByRole('link', { name: 'Calendar' }))
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toHaveFocus()
    })
    expect(document.title).toBe('Calendar · ClearCal')
  })

  it('shows a helpful page for unknown addresses', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/nowhere' })
    await screen.findByRole('heading', { level: 1, name: 'Page not found' })
    await user.click(screen.getByRole('link', { name: 'Go to Today' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })
})

describe('A11Y-007 narrow screen navigation', () => {
  it('collapses navigation behind a Menu button that Escape closes', async () => {
    setViewportNarrow(true)
    const { user } = renderApp({ repository: await demoRepository() })
    await ready()
    const menu = screen.getByRole('button', { name: 'Menu' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()

    await user.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Today' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveFocus()
  })

  it('closes the menu after choosing a destination', async () => {
    setViewportNarrow(true)
    const { user } = renderApp({ repository: await demoRepository() })
    await ready()
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Tasks' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})
