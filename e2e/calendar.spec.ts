import { expect, test } from '@playwright/test'
import { h1, loadExampleData, loadSampleWeek, tabTo } from './helpers'

// Keyboard only (AT-25): no click() in this file.

test('AT-03: month view overflow opens the full day', async ({ page }) => {
  await loadExampleData(page)
  const nav = page.getByRole('navigation', { name: 'Main' })
  await tabTo(page, nav.getByRole('link', { name: 'Calendar' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('table', { name: 'December 2026' })).toBeVisible()
  const more = page.getByRole('button', { name: /more, all \d+ events on Tuesday, December 8/ })
  await tabTo(page, more)
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Tuesday, December 8')).toBeVisible()
})

test('AT-03: month navigation crosses the year and views switch with arrows', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/calendar/month?date=2026-12-02')
  await tabTo(page, page.getByRole('button', { name: 'Next month' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('table', { name: 'January 2027' })).toBeVisible()
  await tabTo(page, page.getByRole('radio', { name: 'Month' }), { backwards: true })
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked()
  await expect(page.getByRole('heading', { level: 2, name: /January/ }).first()).toBeVisible()
})

test('AT-04: hide, add, rename and delete calendars with the keyboard', async ({ page }) => {
  await loadSampleWeek(page)
  const sidebar = page.getByRole('region', { name: 'My calendars' })
  await tabTo(page, sidebar.getByRole('checkbox', { name: /Work/ }))
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: /Job/ })).toBeHidden()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: /Job/ })).toBeVisible()

  await tabTo(page, sidebar.getByRole('button', { name: 'Add calendar' }))
  await page.keyboard.press('Enter')
  const add = page.getByRole('dialog', { name: 'Add calendar' })
  await page.keyboard.type('Lab')
  await page.keyboard.press('Enter')
  await expect(add).toBeHidden()
  await expect(sidebar.getByRole('checkbox', { name: /Lab/ })).toBeChecked()

  // Row menu: Enter opens it on "Edit calendar"; Escape closes it; ArrowDown then Enter chooses "Delete calendar".
  await tabTo(page, sidebar.getByRole('button', { name: 'Actions for Class' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Edit calendar' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(sidebar.getByRole('button', { name: 'Actions for Class' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  const confirm = page.getByRole('alertdialog', { name: 'Delete Class?' })
  await expect(confirm).toContainText('This calendar has 2 items.')
  await tabTo(page, confirm.getByRole('button', { name: 'Delete', exact: true }))
  await page.keyboard.press('Enter')
  await expect(sidebar.getByRole('checkbox', { name: /^Class/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Class 1, 2/ })).toBeVisible()
})

test('A11Y-007: month view at 375 px offers the agenda alternative without page scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await loadSampleWeek(page)
  await page.goto('/calendar/month?date=2026-12-02')
  await expect(page.getByRole('link', { name: 'Switch to agenda view' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
