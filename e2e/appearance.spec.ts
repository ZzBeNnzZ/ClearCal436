import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { loadSampleWeek } from './helpers'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const PAGES = ['/accessibility', '/settings', '/today', '/tasks', '/calendar/month'] as const

async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), `axe violations: ${label}`).toEqual([])
}
async function everyPage(page: Page, label: string) {
  for (const path of PAGES) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectNoAxeViolations(page, `${label} ${path}`)
  }
}
const html = (page: Page, attribute: string) => page.evaluate((a) => document.documentElement.getAttribute(a), attribute)

test('FR-017 / FR-018: dark, colorblind-friendly and high contrast pass axe on every main page and survive a reload', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/accessibility')
  await page.getByRole('radio', { name: 'Dark' }).check()
  await expect.poll(() => html(page, 'data-scheme')).toBe('dark')
  await everyPage(page, 'dark')

  await page.goto('/accessibility')
  await page.getByRole('checkbox', { name: 'High contrast' }).check()
  await expect.poll(() => html(page, 'data-contrast')).toBe('high')
  await everyPage(page, 'dark + high contrast')

  // Dialogs and the scheduling preview use the same tokens.
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Generate schedules' }).click()
  const dialog = page.getByRole('dialog', { name: 'Generate schedules' })
  await dialog.getByRole('button', { name: 'Generate schedules', exact: true }).click()
  await dialog.getByRole('button', { name: 'Preview option 1' }).click({ timeout: 15_000 })
  await expect(dialog.getByText('Proposed').first()).toBeVisible()
  await expectNoAxeViolations(page, 'dark + high contrast scheduling preview')
  await page.keyboard.press('Escape')

  await page.goto('/accessibility')
  await page.getByRole('radio', { name: 'Colorblind-friendly' }).check()
  await expect.poll(() => html(page, 'data-scheme')).toBe('light')
  await everyPage(page, 'colorblind + high contrast')

  await page.reload()
  await expect.poll(() => html(page, 'data-appearance')).toBe('colorblind')
  expect(await html(page, 'data-contrast')).toBe('high')
})

test('FR-017: a custom dark palette is applied, validated and passes axe', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/accessibility')
  await page.getByRole('radio', { name: 'Custom' }).check()
  await page.getByRole('group', { name: 'Base appearance' }).getByText('Dark', { exact: true }).click()
  // The base is a draft until saved.
  expect(await html(page, 'data-scheme')).toBe('light')
  await page.locator('summary').filter({ has: page.getByText('Class', { exact: true }) }).click()
  await page.getByLabel('Class HEX', { exact: true }).fill('#33DDFF')
  await expect(page.getByLabel('Class Red')).toHaveValue('51')
  await page.locator('summary').filter({ has: page.getByText('Work', { exact: true }) }).click()
  await page.getByLabel('Work HEX', { exact: true }).fill('#101018')
  await expect(page.getByText(/too dark to see on the dark background/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save palette' })).toBeDisabled()
  await expectNoAxeViolations(page, 'custom editor with an error')
  await page.getByLabel('Work HEX', { exact: true }).fill('#66FFAA')
  await page.getByRole('button', { name: 'Save palette' }).click()
  await expect(page.getByText('Custom palette saved')).toBeVisible()
  await expect.poll(() => html(page, 'data-scheme')).toBe('dark')
  await everyPage(page, 'custom dark')
})
