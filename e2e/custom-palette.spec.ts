import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './test'
import { loadSampleWeek } from './helpers'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const MONDAY_6AM = new Date('2026-11-30T12:00:00.000Z')
async function axe(page: Page, label: string) {
  await expect(page.locator('html')).not.toHaveClass(/theme-fading/)
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), label).toEqual([])
}
const rgb = (page: Page, selector: string, prop: 'backgroundColor' | 'color') => page.locator(selector).first().evaluate((el, p) => getComputedStyle(el)[p], prop)

test('a light custom category color and a light accent save, propagate everywhere, survive reload and dark mode', async ({ page }) => {
  await loadSampleWeek(page, MONDAY_6AM)
  await page.goto('/accessibility')
  await page.getByText('Colors and categories').click()
  await page.getByRole('radio', { name: /^Custom/ }).check()
  // A light yellow Class and a light blue accent were rejected before; now they are accepted with adjusted text.
  await page.getByRole('textbox', { name: 'Class color, HEX' }).fill('#F5D90A')
  await expect(page.getByLabel('Class color picker')).toHaveValue('#f5d90a')
  await expect(page.getByRole('spinbutton', { name: 'Class red value, 0 to 255' })).toHaveValue('245')
  await page.getByRole('textbox', { name: 'App accent color, HEX' }).fill('#7DA6D9')
  await page.getByRole('button', { name: 'Save colors' }).click()
  await expect(page.getByText('Palette saved')).toBeVisible()
  await axe(page, 'accessibility page after saving light colors')

  await page.goto('/today')
  const card = 'main .event-card'
  expect(await rgb(page, card, 'backgroundColor')).toMatch(/0\.96\d* 0\.85\d* 0\.03\d*|245, 217, 10/)
  expect(await rgb(page, card, 'color')).toBe('rgb(0, 0, 0)')
  // Calendar label icon in the sidebar and the legend example use the same (darkened-for-icons) color source.
  const classRow = page.getByRole('region', { name: 'My calendars' }).getByText('Class', { exact: true }).locator('xpath=..')
  const iconColor = await classRow.locator('svg').first().evaluate((el) => getComputedStyle(el).color)
  expect(iconColor).not.toBe('rgb(37, 99, 169)')
  await axe(page, 'today with light custom colors')

  await page.reload()
  expect(await rgb(page, card, 'color')).toBe('rgb(0, 0, 0)')
  await page.goto('/accessibility')
  await page.getByRole('group', { name: 'Appearance' }).getByText('Dark', { exact: true }).click()
  await page.goto('/calendar/week?date=2026-11-30')
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark')
  expect(await rgb(page, card, 'color')).toBe('rgb(0, 0, 0)')
  await axe(page, 'week in dark with light custom colors')
})
