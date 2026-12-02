import { expect, test } from './test'
import { h1, loadSampleWeek, tabTo } from './helpers'

// FR-025 / AT-36: real animations are on in this spec (test.use motion). Keyboard only; no click().
test.use({ motion: true })

const nav = (page: import('./test').Page) => page.getByRole('navigation', { name: 'Main' })

test('AT-36: pages change through a View Transition, focus still lands on the new heading, and cards rise in', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __vt: number }
    w.__vt = 0
    const original = document.startViewTransition.bind(document)
    document.startViewTransition = ((arg?: unknown) => { w.__vt += 1; return original(arg as never) }) as typeof document.startViewTransition
  })
  await loadSampleWeek(page)
  const card = page.locator('main .event-card').first()
  expect(await card.evaluate((el) => getComputedStyle(el).animationName)).toBe('rise-in')

  await tabTo(page, nav(page).getByRole('link', { name: 'Tasks' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Tasks')).toBeFocused()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __vt: number }).__vt)).toBeGreaterThan(0)
})

test('AT-36: Next day slides forward, and the slide attribute clears itself', async ({ page }) => {
  await loadSampleWeek(page)
  await tabTo(page, page.getByRole('button', { name: 'Next day' }))
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-slide', 'next')
  await expect(h1(page, 'Thursday, December 3')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-slide', /.+/, { timeout: 3000 })
  await tabTo(page, page.getByRole('button', { name: 'Previous day' }), { backwards: true })
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-slide', 'prev')
})

test('AT-36: Reduce motion in Settings turns slides into fades, keyboard only', async ({ page }) => {
  await loadSampleWeek(page)
  await tabTo(page, page.getByRole('link', { name: 'Accessibility settings' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Accessibility')).toBeFocused()
  await tabTo(page, page.getByRole('switch', { name: 'Reduce motion' }))
  await expect(page.locator('html')).not.toHaveAttribute('data-motion', 'reduced')
  await page.keyboard.press('Space')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  await expect(page.getByRole('status').filter({ hasText: 'Reduce motion on' })).toBeAttached()

  await tabTo(page, nav(page).getByRole('link', { name: 'Today' }), { backwards: true })
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Today')).toBeFocused()
  const card = page.locator('main .event-card').first()
  await expect(card).toBeVisible()
  expect(await card.evaluate((el) => getComputedStyle(el).animationName)).toBe('fade-in')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
})
