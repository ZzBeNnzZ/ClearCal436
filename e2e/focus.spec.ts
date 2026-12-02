import { expect, test } from '@playwright/test'
import { h1, loadSampleWeek, tabTo } from './helpers'

// Keyboard only (AT-25): no click() in this file.

test('AT-22: enter Focus Mode, stay in it after a reload, and exit to the previous view', async ({ page }) => {
  await loadSampleWeek(page)
  await tabTo(page, page.getByRole('radio', { name: 'Minimal' }))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Detailed' })).toBeChecked()

  const nav = page.getByRole('navigation', { name: 'Main' })
  await tabTo(page, nav.getByRole('link', { name: 'Focus Mode' }), { backwards: true })
  await page.keyboard.press('Enter')
  await tabTo(page, page.getByRole('button', { name: 'Enter Focus Mode' }))
  await page.keyboard.press('Enter')
  await expect(page.getByText('Focus Mode hides the sidebar, legend and free-time rows. Nothing is deleted.')).toBeVisible()
  await expect(nav).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Next up' })).toBeVisible()

  await page.reload()
  await expect(h1(page, 'Focus Mode')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  await tabTo(page, page.getByRole('banner').getByRole('button', { name: 'Exit Focus Mode' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Today')).toBeFocused()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Detailed' })).toBeChecked()
})
