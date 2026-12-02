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

/** Wed 2026-12-02 09:00 Chicago: inside the study sample week. */
export const SAMPLE_NOW = new Date('2026-12-02T15:00:00.000Z')

/**
 * The sample week is anchored on the first Monday on or after the day it is loaded (ADR-071). The study scenario starts
 * on Monday 2026-11-30, so it is loaded with the clock there and the clock then moves to `now`.
 */
const SAMPLE_LOAD_TIME = new Date('2026-11-30T15:00:00.000Z')

/** Start the app and load the sample week using the keyboard only. */
export async function loadSampleWeek(page: Page, now: Date = SAMPLE_NOW): Promise<void> {
  await page.clock.setFixedTime(SAMPLE_LOAD_TIME)
  await page.goto('/')
  await expect(h1(page, 'Welcome to ClearCal')).toBeVisible()
  await tabTo(page, page.getByRole('button', { name: 'Load the sample week' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Today')).toBeVisible()
  await page.clock.setFixedTime(now)
  await page.reload()
  await expect(h1(page, 'Today')).toBeVisible()
}
/** Start the app with the Example data workspace using the keyboard only. */
export async function loadExampleData(page: Page, now: Date = SAMPLE_NOW): Promise<void> {
  await page.clock.setFixedTime(now)
  await page.goto('/')
  await expect(h1(page, 'Welcome to ClearCal')).toBeVisible()
  await tabTo(page, page.getByRole('button', { name: 'Explore with example data' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Today')).toBeVisible()
}
