import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { h1, loadSampleWeek, tabTo } from './helpers'

// Keyboard only: no click() anywhere in the flow tests (AT-25).

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
// The label follows the state: "Hide view options" while the panel is visible, otherwise "View options".
const toggle = (page: Page) => page.getByRole('button', { name: /^(Hide )?view options$/i })
const rail = (page: Page) => page.getByRole('complementary', { name: 'View options' })

async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(summary, `axe violations on ${label}`).toEqual([])
}

async function expectNoPageHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

test('AT-15 / AT-20 / AT-25: collapse, expand and choose density with the keyboard, persisted across reload', async ({ page }) => {
  await loadSampleWeek(page)
  await expect(rail(page)).toBeVisible()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(toggle(page)).toHaveText('Hide view options')

  // The toggle next to the date picker collapses the rail and keeps focus.
  await tabTo(page, toggle(page))
  await page.keyboard.press('Enter')
  await expect(rail(page)).toBeHidden()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(toggle(page)).toHaveText('View options')
  await expect(toggle(page)).toBeFocused()
  await page.reload()
  await expect(h1(page, 'Today')).toBeVisible()
  await expect(rail(page)).toBeHidden()

  // Expanding moves focus to the rail heading, then density works with the arrow keys.
  await tabTo(page, toggle(page))
  await page.keyboard.press('Space')
  await expect(rail(page).getByRole('heading', { level: 2, name: 'View options' })).toBeFocused()
  await tabTo(page, page.getByRole('radio', { name: 'Minimal' }))
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: 'Balanced' })).toBeChecked()
  await expect(page.getByRole('status')).toHaveText('Information density set to Balanced')
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Balanced' })).toBeChecked()

  // The in-panel button collapses and returns focus to the toggle.
  await tabTo(page, rail(page).getByRole('button', { name: 'Collapse view options panel' }))
  await page.keyboard.press('Enter')
  await expect(rail(page)).toBeHidden()
  await expect(toggle(page)).toBeFocused()
})

test('FR-014: event details replace View options and the previous state returns when they close', async ({ page }) => {
  await loadSampleWeek(page)
  await tabTo(page, page.getByRole('button', { name: /Class 1, 2/ }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Event details' })).toBeVisible()
  await expect(rail(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary', { name: 'Event details' })).toBeHidden()
  await expect(rail(page)).toBeVisible()
  await expect(page.getByRole('button', { name: /Class 1, 2/ })).toBeFocused()
})

test('A11Y-007: the panel never causes page-level horizontal scrolling', async ({ page }) => {
  await loadSampleWeek(page)
  await expectNoPageHorizontalScroll(page)
  await page.goto('/calendar/month')
  await expect(h1(page, 'Calendar')).toBeVisible()
  await expect(rail(page)).toBeVisible()
  await expectNoPageHorizontalScroll(page)
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(rail(page)).toBeHidden()
  await expectNoPageHorizontalScroll(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await expectNoPageHorizontalScroll(page)
})

test('A11Y-007 / AT-25: below 1280 px View options opens as a modal dialog and focus returns', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  await loadSampleWeek(page)
  await expect(rail(page)).toBeHidden()
  await expect(toggle(page)).toHaveAttribute('aria-haspopup', 'dialog')
  await tabTo(page, toggle(page))
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'View options' })
  await expect(dialog).toBeVisible()
  await expectNoAxeViolations(page, 'View options dialog')
  await tabTo(page, dialog.getByRole('radio', { name: 'Minimal' }))
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('radio', { name: 'Balanced' })).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(toggle(page)).toBeFocused()
})

test('AT-26: View options expanded, collapsed and on Calendar have no axe violations', async ({ page }) => {
  await loadSampleWeek(page)
  await expectNoAxeViolations(page, 'Today with View options')
  await page.goto('/calendar/month')
  await expect(rail(page)).toBeVisible()
  await expectNoAxeViolations(page, 'Calendar with View options')
  await tabTo(page, toggle(page))
  await page.keyboard.press('Enter')
  await expect(rail(page)).toBeHidden()
  await expectNoAxeViolations(page, 'Calendar with View options collapsed')
})

test('AT-22 / FR-022: Undo after deleting an event still works after changing View options', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/today?date=2026-11-30')
  await tabTo(page, page.getByRole('button', { name: /Club Meeting/ }))
  await page.keyboard.press('Enter')
  const details = page.getByRole('complementary', { name: 'Event details' })
  await tabTo(page, details.getByRole('button', { name: 'Delete', exact: true }))
  await page.keyboard.press('Enter')
  const confirm = page.getByRole('alertdialog', { name: 'Delete Club Meeting?' })
  await tabTo(page, confirm.getByRole('button', { name: 'Delete', exact: true }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /Club Meeting/ })).toHaveCount(0)
  await tabTo(page, toggle(page))
  await page.keyboard.press('Enter')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await tabTo(page, page.getByRole('button', { name: 'Undo' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /Club Meeting/ })).toBeVisible()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
})
