import { screen, waitFor } from '@testing-library/react'
import { LocalStorageRepository } from '../../../data/repository/LocalStorageRepository'
import { FakeStorage } from '../../../test/fakeStorage'
import { renderApp, TEST_ZONE } from '../../../test/render'

describe('AT-19 high contrast (FR-018)', () => {
  afterEach(() => { delete document.documentElement.dataset.theme })

  it('applies at once, persists across a reload, and turns off again', async () => {
    const storage = new FakeStorage()
    const first = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' })
    await first.reset('demo')
    const { user, unmount } = renderApp({ repository: first, route: '/accessibility' })
    await screen.findByRole('heading', { level: 1, name: 'Accessibility' })
    const toggle = screen.getByRole('switch', { name: 'High contrast' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription('Maximum text contrast, strong borders and a thicker focus outline, in light or dark.')
    await user.click(toggle)
    await waitFor(() => { expect(document.documentElement.dataset.theme).toBe('high-contrast') })
    expect(screen.getByRole('switch', { name: 'High contrast' })).toBeChecked()
    await waitFor(() => { expect(screen.getAllByRole('status').some((el) => el.textContent.includes('High contrast on'))).toBe(true) })
    unmount()
    delete document.documentElement.dataset.theme

    const again = renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }), route: '/accessibility' })
    await screen.findByRole('heading', { level: 1, name: 'Accessibility' })
    await waitFor(() => { expect(document.documentElement.dataset.theme).toBe('high-contrast') })
    await again.user.click(screen.getByRole('switch', { name: 'High contrast' }))
    await waitFor(() => { expect(document.documentElement.dataset.theme).toBeUndefined() })
  })
})
