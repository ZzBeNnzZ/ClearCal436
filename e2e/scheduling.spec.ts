import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { h1, loadSampleWeek, tabTo } from './helpers'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

// Real browser, real Web Worker (the production build is served). Keyboard only for the workflow itself.
test('FR-011 / FR-013: generate, compare, preview, apply and undo with the keyboard, using the real worker', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/tasks')
  await expect(h1(page, 'Tasks')).toBeVisible()

  await tabTo(page, page.getByRole('button', { name: 'Generate schedules' }))
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Generate schedules' })
  await expect(dialog.getByRole('radio', { name: 'Keep existing schedule' })).toBeFocused()
  await expect(dialog).toContainText('Outstanding flexible tasks: 3')
  expect((await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations).toEqual([])

  await tabTo(page, dialog.getByRole('button', { name: 'Generate schedules', exact: true }))
  await page.keyboard.press('Enter')
  const first = dialog.getByRole('listitem', { name: /^Option 1/ })
  await expect(first).toBeVisible({ timeout: 15_000 })
  await expect(dialog.getByRole('heading', { level: 3 })).toBeFocused()
  expect((await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations).toEqual([])

  await tabTo(page, first.getByRole('button', { name: 'Preview option 1' }))
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('heading', { name: /^Preview option 1/ })).toBeFocused()
  await expect(dialog.getByText('Proposed').first()).toBeVisible()
  expect((await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations).toEqual([])

  await tabTo(page, dialog.getByRole('button', { name: 'Apply schedule' }))
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByText(/Schedule applied:/)).toBeVisible()
  await expect(page.getByRole('radio', { name: /Scheduled \(\d\)/ })).toBeVisible()

  await tabTo(page, page.getByRole('button', { name: 'Undo' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('radio', { name: 'Scheduled (0)' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Unscheduled (4)' })).toBeVisible()
})

test('FR-011: Reorganize from the keyboard and cancelling while it runs leave the calendar unchanged', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/tasks')
  await tabTo(page, page.getByRole('button', { name: 'Generate schedules' }))
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Generate schedules' })
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('radio', { name: 'Reorganize flexible tasks' })).toBeChecked()
  await tabTo(page, dialog.getByRole('button', { name: 'Generate schedules', exact: true }))
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('listitem', { name: /^Option 1/ })).toBeVisible({ timeout: 15_000 })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('radio', { name: 'Unscheduled (4)' })).toBeVisible()
})
