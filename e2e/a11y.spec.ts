import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './test'
import { h1, loadExampleData, loadSampleWeek } from './helpers'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(summary, `axe violations on ${label}`).toEqual([])
}

test('AT-26: welcome screen has no axe violations', async ({ page }) => {
  await page.goto('/')
  await expect(h1(page, 'Welcome to ClearCal')).toBeVisible()
  await expectNoAxeViolations(page, 'Welcome')
})

for (const [path, title] of [
  ['/today', 'Today'],
  ['/calendar/month', 'Calendar'],
  ['/calendar/week', 'Calendar'],
  ['/calendar/agenda', 'Calendar'],
  ['/tasks', 'Tasks'],
  ['/focus', 'Focus Mode'],
  ['/settings', 'Settings'],
  ['/accessibility', 'Accessibility'],
  ['/missing-page', 'Page not found'],
] as const) {
  test(`AT-26: ${path} (${title}) has no axe violations`, async ({ page }) => {
    await loadSampleWeek(page)
    await page.goto(path)
    await expect(h1(page, title)).toBeVisible()
    await expectNoAxeViolations(page, title)
  })
}

test('AT-26: open confirm dialog has no axe violations', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Reset to empty' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await expectNoAxeViolations(page, 'Reset confirm dialog')
})

test('AT-33 / A11Y-011: interactive targets are at least 24×24 px at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await loadSampleWeek(page)
  for (const path of ['/today', '/calendar/month', '/calendar/week', '/calendar/agenda', '/tasks?show=all', '/focus', '/settings', '/accessibility']) {
    await page.goto(path)
    const tooSmall = await page.evaluate(() => {
      const targets = [...document.querySelectorAll<HTMLElement>('button, a[href], label:has(input[type="radio"]), input:not([type="radio"]), select')]
      return targets
        .filter((el) => !el.closest('.sr-only') && !el.classList.contains('sr-only'))
        .map((el) => ({ el, rect: el.getBoundingClientRect() }))
        .filter(({ rect }) => rect.width > 0 && rect.height > 0 && (rect.width < 24 || rect.height < 24))
        .map(({ el, rect }) => `${el.tagName} "${el.textContent.trim()}" ${String(Math.round(rect.width))}×${String(Math.round(rect.height))}`)
    })
    expect(tooSmall, path).toEqual([])
  }
})

test('A11Y-009: the device reduced-motion setting replaces slides with fades', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await loadSampleWeek(page)
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  const card = page.locator('main .event-card').first()
  await expect(card).toBeVisible()
  expect(await card.evaluate((el) => getComputedStyle(el).animationName)).toBe('fade-in')
  expect(await card.evaluate((el) => getComputedStyle(el).transform)).toBe('none')
})

test('AT-26: Phase 1 dialogs and panels have no axe violations', async ({ page }) => {
  await loadExampleData(page)
  await expectNoAxeViolations(page, 'Today with example data')
  await page.getByRole('button', { name: /Team standup/ }).first().click()
  await expect(page.getByRole('dialog', { name: /Team standup/ })).toBeVisible()
  await expectNoAxeViolations(page, 'Event details dialog')
  await page.getByRole('dialog', { name: /Team standup/ }).getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('dialog', { name: 'Edit event' })).toBeVisible()
  await expectNoAxeViolations(page, 'Edit event dialog')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Actions for Class' }).click()
  await page.getByRole('menuitem', { name: 'Delete calendar' }).click()
  await expect(page.getByRole('alertdialog', { name: 'Delete Class?' })).toBeVisible()
  await expectNoAxeViolations(page, 'Delete calendar dialog')
})

test('AT-26: month view with example data has no axe violations', async ({ page }) => {
  await loadExampleData(page)
  await page.goto('/calendar/month')
  await expect(page.getByRole('table')).toBeVisible()
  await expectNoAxeViolations(page, 'Month with example data')
})

test('AT-26: Phase 2 task screens have no axe violations', async ({ page }) => {
  await loadExampleData(page)
  for (const show of ['unscheduled', 'scheduled', 'completed', 'all']) {
    await page.goto(`/tasks?show=${show}`)
    await expect(h1(page, 'Tasks')).toBeVisible()
    await expectNoAxeViolations(page, `Tasks (${show})`)
  }
  await page.getByRole('listitem', { name: 'Read chapter 5' }).getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible()
  await expectNoAxeViolations(page, 'Edit task dialog')
  await page.keyboard.press('Escape')
  await page.getByRole('listitem', { name: 'Read chapter 5' }).getByRole('button', { name: 'Add time manually' }).click()
  await expect(page.getByRole('dialog', { name: 'Schedule time for Read chapter 5' })).toBeVisible()
  await expectNoAxeViolations(page, 'Block dialog')
  await page.keyboard.press('Escape')
  await page.goto('/settings')
  await expect(page.getByRole('group', { name: 'Time window 1' })).toBeVisible()
  await expectNoAxeViolations(page, 'Settings with scheduling hours')
})
