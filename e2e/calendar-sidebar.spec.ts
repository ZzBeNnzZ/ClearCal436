import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { h1, loadExampleData, loadSampleWeek, tabTo } from './helpers'

// Keyboard only in the flow tests (AT-25).

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const sidebar = (page: Page) => page.getByRole('region', { name: 'My calendars' })

async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(summary, `axe violations on ${label}`).toEqual([])
}

async function noPageHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test('AT-04 / AT-25: bulk visibility, count and focus work with the keyboard alone', async ({ page }) => {
  await loadSampleWeek(page)
  const region = sidebar(page)
  await expect(region.getByText('6 of 6 calendars visible')).toBeVisible()
  await expect(region.getByRole('button', { name: 'Select all', exact: true })).toBeDisabled()
  await tabTo(page, region.getByRole('button', { name: 'Deselect all', exact: true }))
  await page.keyboard.press('Enter')
  await expect(region.getByText('0 of 6 calendars visible')).toBeVisible()
  await expect(region.getByRole('button', { name: 'Deselect all', exact: true })).toBeDisabled()
  await expect(region.getByRole('button', { name: 'Select all', exact: true })).toBeFocused()
  await expect(page.getByRole('button', { name: /Class 1, 2/ })).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(region.getByText('6 of 6 calendars visible')).toBeVisible()
  await expect(region.getByRole('button', { name: 'Deselect all', exact: true })).toBeFocused()
  await expect(page.getByRole('button', { name: /Class 1, 2/ })).toBeVisible()
})

test('AT-04 / FR-019: collapse My calendars with the keyboard; it persists and keeps visibility', async ({ page }) => {
  await loadSampleWeek(page)
  const region = sidebar(page)
  const heading = region.getByRole('button', { name: 'My calendars' })
  await tabTo(page, heading)
  await page.keyboard.press('Enter')
  await expect(heading).toHaveAttribute('aria-expanded', 'false')
  await expect(region.getByRole('checkbox')).toHaveCount(0)
  await expect(heading).toBeFocused()
  await page.reload()
  await expect(h1(page, 'Today')).toBeVisible()
  await expect(heading).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('button', { name: /Class 1, 2/ }).or(page.getByRole('button', { name: /Job/ })).first()).toBeVisible()
  await tabTo(page, heading)
  await page.keyboard.press('Space')
  await expect(region.getByRole('checkbox', { name: 'Class' })).toBeChecked()
})

test('AT-04: edit through the row menu shows a live preview, and deleting returns focus to a surviving control', async ({ page }) => {
  await loadSampleWeek(page)
  const region = sidebar(page)
  await tabTo(page, region.getByRole('button', { name: 'Actions for Homework' }))
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  const edit = page.getByRole('dialog', { name: 'Edit Homework' })
  await expect(edit).toBeVisible()
  const preview = edit.getByRole('group', { name: 'Sidebar preview' })
  await expect(preview).toContainText('Homework')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Assignments')
  await expect(preview).toContainText('Assignments')
  await expectNoAxeViolations(page, 'Edit calendar dialog')
  await page.keyboard.press('Escape')
  await expect(region.getByRole('button', { name: 'Actions for Homework' })).toBeFocused()

  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  const confirm = page.getByRole('alertdialog', { name: 'Delete Homework?' })
  await tabTo(page, confirm.getByRole('button', { name: 'Delete', exact: true }))
  await page.keyboard.press('Enter')
  await expect(region.getByRole('checkbox', { name: 'Homework' })).toHaveCount(0)
  await expect(region.getByRole('checkbox', { name: 'Meetings' })).toBeFocused()
  await tabTo(page, page.getByRole('button', { name: 'Undo' }))
  await page.keyboard.press('Enter')
  await expect(region.getByRole('checkbox', { name: 'Homework' })).toBeVisible()
})

test('AT-26: the sidebar, an open menu, the collapsed section, and Add calendar have no axe violations', async ({ page }) => {
  await loadExampleData(page)
  await expectNoAxeViolations(page, 'sidebar expanded')
  await sidebar(page).getByRole('button', { name: 'Actions for Class' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await expectNoAxeViolations(page, 'row menu open')
  await page.keyboard.press('Escape')
  await sidebar(page).getByRole('button', { name: 'Add calendar' }).click()
  await page.getByRole('textbox', { name: /Calendar name/ }).fill('Studio')
  await expectNoAxeViolations(page, 'Add calendar dialog with preview')
  await page.keyboard.press('Escape')
  await sidebar(page).getByRole('button', { name: 'My calendars' }).click()
  await expect(sidebar(page).getByRole('checkbox')).toHaveCount(0)
  await expectNoAxeViolations(page, 'sidebar collapsed')
})

test('A11Y-007: long names and bulk buttons never cause horizontal scroll, and the menu is not clipped', async ({ page }) => {
  const longName = 'A very long calendar name that needs to wrap rather than overflow'
  await loadSampleWeek(page)
  await sidebar(page).getByRole('button', { name: 'Add calendar' }).click()
  await page.getByRole('textbox', { name: /Calendar name/ }).fill(longName.slice(0, 60))
  await page.getByRole('dialog', { name: 'Add calendar' }).getByRole('button', { name: 'Add calendar', exact: true }).click()
  await expect(sidebar(page).getByRole('checkbox', { name: /A very long/ })).toBeVisible()

  for (const width of [1280, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 800 })
    if (width < 768) {
      await page.getByRole('button', { name: 'Menu' }).click()
      await expect(sidebar(page)).toBeVisible()
    }
    expect(await noPageHorizontalScroll(page), `page scroll at ${String(width)}px`).toBeLessThanOrEqual(0)
    const last = sidebar(page).getByRole('button', { name: /^Actions for A very long/ })
    await last.scrollIntoViewIfNeeded()
    await last.click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    const box = await menu.boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      // The menu must be the topmost element at its center (not clipped or covered by the sidebar or drawer).
      const covered = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="menu"]') === null, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
      expect(covered, `menu covered at ${String(width)}px`).toBe(false)
    }
    await page.keyboard.press('Escape')
  }
})

test('AT-04: Select all and Deselect all are equal-width, readable and fit without clipping', async ({ page }) => {
  await loadSampleWeek(page)
  const select = sidebar(page).getByRole('button', { name: 'Select all', exact: true })
  const deselect = sidebar(page).getByRole('button', { name: 'Deselect all', exact: true })
  const a = await select.boundingBox()
  const b = await deselect.boundingBox()
  if (!a || !b) throw new Error('buttons not visible')
  // Side by side on the desktop sidebar, equal widths, and at least 44 px tall.
  expect(Math.abs(a.y - b.y)).toBeLessThan(2)
  expect(Math.abs(a.width - b.width)).toBeLessThan(2)
  expect(Math.min(a.height, b.height)).toBeGreaterThanOrEqual(44)
  for (const button of [select, deselect]) {
    const clipped = await button.evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(clipped).toBe(false)
  }
  // When the column is too narrow they stack instead of overflowing.
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByRole('button', { name: 'Menu' }).click()
  const narrowA = await select.boundingBox()
  const narrowB = await deselect.boundingBox()
  if (!narrowA || !narrowB) throw new Error('buttons not visible')
  expect(narrowA.x + narrowA.width).toBeLessThanOrEqual(320)
  expect(narrowB.x + narrowB.width).toBeLessThanOrEqual(320)
})
