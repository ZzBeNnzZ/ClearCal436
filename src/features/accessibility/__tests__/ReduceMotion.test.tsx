import { screen, waitFor } from '@testing-library/react'
import { must } from '../../../test/must'
import { demoRepository, renderApp } from '../../../test/render'
import { setDeviceReducedMotion } from '../../../test/setup'
import { markSlide, slideBetween } from '../../../shared/a11y/slide'

async function openSettings() {
  const repository = await demoRepository()
  const utils = renderApp({ repository, route: '/accessibility' })
  await screen.findByRole('heading', { level: 1, name: 'Accessibility' })
  return { repository, ...utils }
}

describe('AT-36 reduce motion (FR-025)', () => {
  it('is off by default and described in plain words', async () => {
    await openSettings()
    const toggle = screen.getByRole('switch', { name: 'Reduce motion' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription(/quick fade/)
    expect(document.documentElement).not.toHaveAttribute('data-motion')
  })

  it('applies at once, persists, announces, and turns off again', async () => {
    const { repository, user } = await openSettings()
    await user.click(screen.getByRole('switch', { name: 'Reduce motion' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-motion', 'reduced') })
    expect(must(await repository.load()).preferences.reduceMotion).toBe(true)
    await waitFor(() => { expect(screen.getAllByRole('status').some((el) => el.textContent.includes('Reduce motion on'))).toBe(true) })
    await user.click(screen.getByRole('switch', { name: 'Reduce motion' }))
    await waitFor(() => { expect(document.documentElement).not.toHaveAttribute('data-motion') })
    expect(must(await repository.load()).preferences.reduceMotion).toBe(false)
  })

  it('can be switched with the keyboard', async () => {
    const { user } = await openSettings()
    screen.getByRole('switch', { name: 'Reduce motion' }).focus()
    await user.keyboard(' ')
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-motion', 'reduced') })
  })

  it('follows the device setting even when the app setting is off', async () => {
    setDeviceReducedMotion(true)
    await openSettings()
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-motion', 'reduced') })
    expect(screen.getByRole('switch', { name: 'Reduce motion' })).not.toBeChecked()
  })

  it('works alongside dark mode and the palette fade without changing the saved theme', async () => {
    const { user } = await openSettings()
    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    await waitFor(() => { expect(document.documentElement).toHaveClass('theme-fading') })
    await user.click(screen.getByRole('switch', { name: 'Reduce motion' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-motion', 'reduced') })
    expect(document.documentElement).toHaveAttribute('data-scheme', 'dark')
  })
})

describe('FR-025 slide direction', () => {
  it('slides forward to a later date and back to an earlier one, then clears itself', () => {
    vi.useFakeTimers()
    expect(slideBetween('2026-12-02', '2026-12-03')).toBe('next')
    expect(slideBetween('2026-12-02', '2026-12-01')).toBe('prev')
    markSlide('prev')
    expect(document.documentElement).toHaveAttribute('data-slide', 'prev')
    vi.advanceTimersByTime(900)
    expect(document.documentElement).not.toHaveAttribute('data-slide')
    vi.useRealTimers()
  })
})
