import { expect, test } from './test'
import { expectFocusNotOnBody, h1, loadSampleWeek, tabTo } from './helpers'

// Keyboard only: no click() anywhere in this file (AT-25).

test('AT-01 / AT-25: every destination, density and reset work with the keyboard alone', async ({ page }) => {
  await loadSampleWeek(page)
  const nav = page.getByRole('navigation', { name: 'Main' })

  for (const name of ['Calendar', 'Tasks', 'Focus Mode', 'Settings', 'Today']) {
    // Navigation comes before main content: from the focused page heading, Shift+Tab is the short way back.
    await tabTo(page, nav.getByRole('link', { name }), { backwards: true })
    await page.keyboard.press('Enter')
    await expect(h1(page, name)).toBeVisible()
    await expect(h1(page, name)).toBeFocused()
    await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
    await expectFocusNotOnBody(page)
  }

  // Density: arrow keys inside the radio group, then persists across reload (AT-15, AT-20).
  await tabTo(page, page.getByRole('radio', { name: 'Minimal' }))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Detailed' })).toBeChecked()
  await expect(page.getByRole('status')).toHaveText('Information density set to Detailed')
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Detailed' })).toBeChecked()

  // Reset: Escape cancels with no change; confirming resets (AT-23, AT-24).
  await tabTo(page, nav.getByRole('link', { name: 'Settings' }))
  await page.keyboard.press('Enter')
  const resetButton = page.getByRole('button', { name: 'Reset to empty' })
  await tabTo(page, resetButton)
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('alertdialog', { name: 'Reset to an empty calendar?' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(resetButton).toBeFocused()

  await page.keyboard.press('Enter')
  await tabTo(page, dialog.getByRole('button', { name: 'Reset to empty' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Today')).toBeVisible()
  await expect(page.getByText('No calendars yet.')).toBeVisible()
})

test('AT-26: skip link is the first Tab stop and jumps to main content', async ({ page }) => {
  await loadSampleWeek(page)
  await page.reload()
  await expect(h1(page, 'Today')).toBeVisible()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to main content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
})

test('UI: buttons, headings, and labels display Title Case text', async ({ page }) => {
  await loadSampleWeek(page)
  const textTransformations = await page.locator('button, label, h1, h2, h3, h4, h5, h6').evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).textTransform),
  )

  expect(textTransformations.length).toBeGreaterThan(0)
  expect(textTransformations.every((value) => value === 'capitalize')).toBe(true)
})

test('A11Y-007: narrow screen menu works with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await loadSampleWeek(page)
  const menu = page.getByRole('button', { name: 'Menu' })
  await tabTo(page, menu)
  await page.keyboard.press('Enter')
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Today' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(menu).toBeFocused()

  await page.keyboard.press('Enter')
  await tabTo(page, nav.getByRole('link', { name: 'Tasks' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Tasks')).toBeFocused()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(scrollWidth).toBeLessThanOrEqual(375)
})
