import { screen, waitFor } from '@testing-library/react'
import { LocalStorageRepository } from '../../../data/repository/LocalStorageRepository'
import { FakeStorage } from '../../../test/fakeStorage'
import { TEST_ZONE, renderApp } from '../../../test/render'

describe('AT-15 / AT-21 density preference on Today', () => {
  it('persists the chosen density across a reload', async () => {
    const storage = new FakeStorage()
    const first = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage })
    await first.reset('demo')
    const { user, unmount } = renderApp({ repository: first })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('radio', { name: 'Minimal' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Detailed' }))
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Detailed' })).toBeChecked()
    })
    unmount()

    renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage }) })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('radio', { name: 'Detailed' })).toBeChecked()
  })

  it('announces the density change', async () => {
    const storage = new FakeStorage()
    const repository = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage })
    await repository.reset('demo')
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(screen.getByRole('radio', { name: 'Balanced' }))
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Information density set to Balanced')
    })
  })

  it('shows each calendar with its name and category, not color alone', async () => {
    const storage = new FakeStorage()
    const repository = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage })
    await repository.reset('demo')
    renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(screen.getByRole('listitem', { name: 'Class calendar, Class category' })).toBeInTheDocument()
  })
})
