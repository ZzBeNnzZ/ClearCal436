import { expect, type Locator, type Page } from '@playwright/test'

/** Press Tab until `target` has focus. Fails after 60 presses: the control is unreachable by keyboard (AT-25). */
export async function tabTo(page: Page, target: Locator, { backwards = false } = {}): Promise<void> {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab')
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return
  }
  throw new Error(`Could not reach ${target.toString()} with the keyboard`)
}

export async function expectFocusNotOnBody(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.activeElement !== document.body && document.activeElement !== null)).toBe(true)
}

export function h1(page: Page, name: string): Locator {
  return page.getByRole('heading', { level: 1, name })
}

/** Start the app and load the sample week using the keyboard only. */
export async function loadSampleWeek(page: Page): Promise<void> {
  await page.goto('/')
  await expect(h1(page, 'Welcome to ClearCal')).toBeVisible()
  await tabTo(page, page.getByRole('button', { name: 'Load the sample week' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Today')).toBeVisible()
}
