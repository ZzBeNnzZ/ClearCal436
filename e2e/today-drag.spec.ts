import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './test'
import { loadSampleWeek } from './helpers'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
/** Mon 2026-11-30 06:00 Chicago. */
const MONDAY_6AM = new Date('2026-11-30T12:00:00.000Z')
async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), label).toEqual([])
}
/** Start an HTML5 drag on the card and hover the first drop target, leaving the drag in progress. */
async function startDrag(page: Page, title: RegExp) {
  const source = page.getByRole('list', { name: /^Schedule for/ }).getByRole('button', { name: title }).locator('xpath=ancestor::li[@draggable="true"]')
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer())
  await source.dispatchEvent('dragstart', { dataTransfer })
  const target = page.locator('[data-drop-target]').first()
  await expect(target).toBeVisible()
  await target.dispatchEvent('dragover', { dataTransfer })
  return { source, target, dataTransfer }
}

test('Today: drag a recurring event into free time, then undo (one occurrence only)', async ({ page }) => {
  await loadSampleWeek(page, MONDAY_6AM)
  const { source, target, dataTransfer } = await startDrag(page, /Club Meeting/)
  await expect(target).toHaveText('Drop: 11:00 AM – 1:00 PM')
  await axe(page, 'while dragging')
  await target.dispatchEvent('drop', { dataTransfer })
  await source.dispatchEvent('dragend', { dataTransfer })
  await expect(page.getByText('Moved Club Meeting to 11:00 AM – 1:00 PM')).toBeVisible()
  await expect(page.getByRole('list', { name: /^Schedule for/ }).getByRole('button', { name: /11:00 AM – 1:00 PM.*Club Meeting/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('list', { name: /^Schedule for/ }).getByRole('button', { name: /6:00 – 8:00 PM.*Club Meeting/ })).toBeVisible()
})

test('Today: drop targets stay readable in dark high contrast', async ({ page }) => {
  await loadSampleWeek(page, MONDAY_6AM)
  await page.goto('/accessibility')
  await page.getByRole('group', { name: 'Appearance' }).getByText('Dark', { exact: true }).click()
  await page.getByRole('switch', { name: 'High contrast' }).check()
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark')
  await page.goto('/today')
  await expect(page.locator('html')).not.toHaveClass(/theme-fading/)
  await startDrag(page, /Club Meeting/)
  await axe(page, 'dark high contrast while dragging')
})

test('Week: drag an event to another day and undo; Agenda targets readable in high contrast', async ({ page }) => {
  await loadSampleWeek(page, MONDAY_6AM)
  await page.goto('/calendar/week?date=2026-11-30')
  const monday = page.getByRole('region', { name: 'Monday, November 30' })
  const source = monday.getByRole('button', { name: /Club Meeting/ }).locator('xpath=ancestor::li[@draggable="true"]')
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer())
  await source.dispatchEvent('dragstart', { dataTransfer })
  const target = page.getByRole('region', { name: 'Tuesday, December 1' }).locator('[data-drop-target]').first()
  await expect(target).toBeVisible()
  await target.dispatchEvent('dragover', { dataTransfer })
  await axe(page, 'week while dragging')
  await target.dispatchEvent('drop', { dataTransfer })
  // The card re-renders under Tuesday, so the Monday source no longer exists to receive dragend; the drop ends the drag.
  await expect(page.getByText(/^Moved Club Meeting to /)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tuesday, December 1' }).getByRole('button', { name: /Club Meeting/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(monday.getByRole('button', { name: /Club Meeting/ })).toBeVisible()

  await page.goto('/accessibility')
  await page.getByRole('switch', { name: 'High contrast' }).check()
  await page.goto('/calendar/agenda?date=2026-11-30')
  await expect(page.locator('html')).not.toHaveClass(/theme-fading/)
  const agendaSource = page.getByRole('region', { name: 'Monday, November 30' }).getByRole('button', { name: /Job/ }).locator('xpath=ancestor::li[@draggable="true"]')
  const dt2 = await page.evaluateHandle(() => new DataTransfer())
  await agendaSource.dispatchEvent('dragstart', { dataTransfer: dt2 })
  await page.locator('[data-drop-target]').first().dispatchEvent('dragover', { dataTransfer: dt2 })
  await axe(page, 'agenda while dragging in light high contrast')
})
