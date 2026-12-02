import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { h1, loadSampleWeek, tabTo } from './helpers'

// Keyboard only (AT-25): no click() in this file. fill() is used for number/date/time fields, as a keyboard user types them.

/** Mon 2026-11-30 06:00 Chicago: start of the study week, before any deadline (EVAL-2). */
const MONDAY_6AM = new Date('2026-11-30T12:00:00.000Z')
/** Mon 2026-11-30 21:00 Chicago: only Monday night and Tuesday morning are free before 10:30 AM. */
const MONDAY_9PM = new Date('2026-12-01T03:00:00.000Z')
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(summary, `axe violations on ${label}`).toEqual([])
}

async function goToTasks(page: Page) {
  await tabTo(page, page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tasks' }), { backwards: true })
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Tasks')).toBeFocused()
}

async function openFindTimes(page: Page, title: string) {
  const row = page.getByRole('listitem', { name: title })
  await tabTo(page, row.getByRole('button', { name: 'Find times' }))
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: `Suggested times for ${title}` })
  await expect(dialog).toBeVisible()
  return dialog
}

test('EVAL-2 / AT-12: schedule all four sample tasks from the first suggestion, with no conflicts', async ({ page }) => {
  await loadSampleWeek(page, MONDAY_6AM)
  await goToTasks(page)
  const expected = [
    ['Grocery Shopping', 'Suggestion 1: Monday, Nov 30, 7:00 – 8:00 AM'],
    ['Assignment', 'Suggestion 1: Monday, Nov 30, 11:00 AM – 1:00 PM'],
    ['Study for a test', 'Suggestion 1: Monday, Nov 30, 1:00 – 4:00 PM'],
    ['Gym', 'Suggestion 1: Tuesday, Dec 1, 7:00 – 10:00 AM'],
  ] as const
  for (const [title, suggestion] of expected) {
    const dialog = await openFindTimes(page, title)
    await expect(dialog).toContainText('Nothing is added until you confirm.')
    await expect(dialog.getByRole('radio', { name: suggestion })).toBeChecked()
    await tabTo(page, dialog.getByRole('button', { name: 'Add to calendar' }))
    await page.keyboard.press('Enter')
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('listitem', { name: title })).toHaveCount(0)
  }
  await expect(page.getByRole('radio', { name: 'Unscheduled (0)' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Scheduled (4)' })).toBeVisible()

  await tabTo(page, page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' }), { backwards: true })
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Today')).toBeFocused()
  await expect(page.getByRole('heading', { name: /Task blocks with conflicts/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /Flexible tasks needing a time/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /1:00 – 4:00 PM\s*,\s*Study for a test/ })).toBeVisible()
})

test('AT-13: “Save and find times” explains a split is needed, allows it, and adds both blocks', async ({ page }) => {
  await loadSampleWeek(page, MONDAY_9PM)
  await tabTo(page, page.getByRole('button', { name: 'Add event' }))
  await page.keyboard.press('Enter')
  const editor = page.getByRole('dialog', { name: 'Add event' })
  await page.keyboard.type('Lab report')
  await tabTo(page, editor.getByRole('radio', { name: 'Fixed event' }))
  await page.keyboard.press('ArrowRight')
  await editor.getByRole('spinbutton', { name: 'Hours' }).fill('5')
  await editor.getByLabel('Deadline date').fill('2026-12-01')
  await editor.getByLabel('Deadline time').fill('10:30')
  await tabTo(page, editor.getByRole('button', { name: 'Save and find times' }))
  await page.keyboard.press('Enter')

  const dialog = page.getByRole('dialog', { name: 'Suggested times for Lab report' })
  await expect(dialog).toContainText('There’s no single free stretch of 5 hours before Tuesday, Dec 1, 10:30 AM. Allow splitting to use shorter blocks.')
  await expectNoAxeViolations(page, 'no-plan panel')
  await tabTo(page, dialog.getByRole('button', { name: 'Allow splitting' }))
  await page.keyboard.press('Enter')
  const option = dialog.getByRole('radio', { name: 'Suggestion 1: 2 blocks, 5 hours total' })
  await expect(option).toBeChecked()
  await expect(option).toBeFocused()
  await tabTo(page, dialog.getByRole('button', { name: 'Add to calendar' }))
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: /Lab report.*flexible task block 1 of 2/ })).toBeVisible()
})

test('AT-14: a plan made stale in another tab is refused with fresh suggestions, then undo after confirm', async ({ page, context }) => {
  await loadSampleWeek(page)
  await goToTasks(page)
  const dialog = await openFindTimes(page, 'Study for a test')
  await expect(dialog.getByRole('radio', { name: 'Suggestion 1: Wednesday, Dec 2, 11:00 AM – 2:00 PM' })).toBeChecked()
  await expectNoAxeViolations(page, 'plan preview')

  // Another tab saves a busy event over the first suggestion.
  const other = await context.newPage()
  await other.goto('/')
  await other.evaluate(() => {
    const key = 'clearcal.state.v1'
    const s = JSON.parse(localStorage.getItem(key) ?? '{}') as { revision: number; fixedEvents: unknown[] }
    s.fixedEvents.push({
      id: 'advising', type: 'fixed', calendarId: 'demo-cal-meetings', categoryId: 'cat-meetings', title: 'Advising', priority: 'unlisted',
      tags: [], createdAt: '2026-12-02T14:00:00.000Z', updatedAt: '2026-12-02T14:00:00.000Z', busy: true,
      span: { allDay: false, start: '2026-12-02T18:00:00.000Z', end: '2026-12-02T19:00:00.000Z', timeZone: 'America/Chicago' },
    })
    s.revision += 1
    localStorage.setItem(key, JSON.stringify(s))
  })
  await other.close()

  await page.bringToFront()
  await tabTo(page, dialog.getByRole('button', { name: 'Add to calendar' }))
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('alert')).toContainText('The suggestions are updated.')
  await expect(page.getByRole('radio', { name: 'Scheduled (0)' })).toBeAttached()
  const fresh = dialog.getByRole('radio', { name: 'Suggestion 1: Wednesday, Dec 2, 1:00 – 4:00 PM' })
  await expect(fresh).toBeChecked()
  await expect(fresh).toBeFocused()

  await tabTo(page, dialog.getByRole('button', { name: 'Add to calendar' }))
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('radio', { name: 'Scheduled (1)' })).toBeVisible()
  await tabTo(page, page.getByRole('button', { name: 'Undo' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('radio', { name: 'Scheduled (0)' })).toBeVisible()
})

test('SPEC §4.3: a new commitment over a confirmed block shows a conflict banner and can be rescheduled', async ({ page }) => {
  await loadSampleWeek(page)
  await goToTasks(page)
  const dialog = await openFindTimes(page, 'Study for a test')
  await tabTo(page, dialog.getByRole('button', { name: 'Add to calendar' }))
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()

  // Add a fixed event over the confirmed block (Wed 11:00 AM – 2:00 PM).
  await tabTo(page, page.getByRole('button', { name: 'Add event' }), { backwards: true })
  await page.keyboard.press('Enter')
  const editor = page.getByRole('dialog', { name: 'Add event' })
  await page.keyboard.type('Advising')
  await editor.getByLabel('Start time').fill('12:00')
  await editor.getByLabel('End time').fill('12:30')
  await tabTo(page, editor.getByRole('button', { name: /Save event|Save anyway/ }))
  await page.keyboard.press('Enter')
  if (await editor.isVisible()) {
    await tabTo(page, editor.getByRole('button', { name: 'Save anyway' }))
    await page.keyboard.press('Enter')
  }
  await expect(editor).toBeHidden()

  await tabTo(page, page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' }), { backwards: true })
  await page.keyboard.press('Enter')
  const banner = page.getByRole('region', { name: 'Task blocks with conflicts: 1' })
  await expect(banner).toContainText('Nothing was moved.')
  await expectNoAxeViolations(page, 'conflict banner')
  await tabTo(page, banner.getByRole('link', { name: 'Review conflicts' }))
  await page.keyboard.press('Enter')
  const row = page.getByRole('listitem', { name: 'Study for a test' })
  await expect(row).toContainText('Conflicts with Advising (12:00 – 12:30 PM)')
  await tabTo(page, row.getByRole('button', { name: /^Find a new time/ }))
  await page.keyboard.press('Enter')
  const reschedule = page.getByRole('dialog', { name: 'Suggested times for Study for a test' })
  await expect(reschedule.getByRole('radio', { name: 'Suggestion 1: Wednesday, Dec 2, 12:30 – 3:30 PM' })).toBeChecked()
  await tabTo(page, reschedule.getByRole('button', { name: 'Move to this time' }))
  await page.keyboard.press('Enter')
  await expect(reschedule).toBeHidden()
  await expect(row).not.toContainText('Conflicts with')
})
