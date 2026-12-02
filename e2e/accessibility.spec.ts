import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './test'
import { h1, loadExampleData, loadSampleWeek, tabTo } from './helpers'

// Phase 4 (FR-014–019, EVAL-3/4/5). Flow tests are keyboard only: no click(). fill() is used for text fields.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(summary, `axe violations on ${label}`).toEqual([])
}

type Theme = 'normal' | 'high contrast' | 'custom palette' | 'colorblind palette' | 'muted palette' | 'high contrast palette'
  | 'dark' | 'dark custom palette' | 'dark colorblind palette' | 'dark muted palette'
const PRESET_IDS: Partial<Record<Theme, string>> = {
  'colorblind palette': 'colorblind', 'muted palette': 'muted', 'high contrast palette': 'high-contrast',
  'dark colorblind palette': 'colorblind', 'dark muted palette': 'muted',
}
/** Test setup only: write the theme straight into saved data, then reload (the flows below use the real UI). */
async function useTheme(page: Page, theme: Theme) {
  if (theme === 'normal') return
  await page.evaluate((t) => {
    const key = 'clearcal.state.v1'
    const s = JSON.parse(localStorage.getItem(key) ?? '{}') as { revision: number; preferences: { highContrast: boolean; colorScheme?: string; paletteId: string; customAccent?: string }; categories: { id: string; color: string }[] }
    if (t.name.startsWith('dark')) s.preferences.colorScheme = 'dark'
    if (t.preset) s.preferences.paletteId = t.preset
    else if (t.name === 'high contrast') s.preferences.highContrast = true
    else if (t.name.includes('custom')) {
      s.categories = s.categories.map((c) => (c.id === 'cat-homework' ? { ...c, color: '#0B6E4F' } : c.id === 'cat-personal' ? { ...c, color: '#7A2E00' } : c))
      s.preferences.paletteId = 'custom'
      s.preferences.customAccent = '#0F5FA6'
    }
    s.revision += 1
    localStorage.setItem(key, JSON.stringify(s))
  }, { name: theme, preset: PRESET_IDS[theme] })
  await page.reload()
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })

for (const theme of [
  'normal', 'high contrast', 'custom palette', 'colorblind palette', 'muted palette', 'high contrast palette',
  'dark', 'dark custom palette', 'dark colorblind palette', 'dark muted palette',
] as const) {
  test(`AT-26 / AT-19: every page and Phase 3–4 dialog passes axe in ${theme}`, async ({ page }) => {
    await loadExampleData(page)
    await useTheme(page, theme)
    if (theme === 'high contrast') await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast')
    if (theme.startsWith('dark')) await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark')
    for (const [path, title] of [
      ['/today', 'Today'], ['/calendar/month', 'Calendar'], ['/calendar/week', 'Calendar'], ['/calendar/agenda', 'Calendar'],
      ['/tasks?show=all', 'Tasks'], ['/focus', 'Focus Mode'], ['/settings', 'Settings'], ['/accessibility', 'Accessibility'],
    ] as const) {
      await page.goto(path)
      await expect(h1(page, title)).toBeVisible()
      await expectNoAxeViolations(page, `${path} (${theme})`)
    }
    // Open filters with an active summary and the legend.
    await page.goto('/calendar/month')
    await page.getByText('Filters', { exact: true }).click()
    await page.getByRole('checkbox', { name: 'Unlisted' }).uncheck()
    await expect(page.getByRole('region', { name: 'Active filters' })).toBeVisible()
    await page.getByText('Legend: icons, colors and labels').click()
    await expectNoAxeViolations(page, `filters + legend (${theme})`)
    await page.getByRole('button', { name: 'Reset filters' }).click()
    // Details, plan preview and manual block dialog.
    await page.goto('/calendar/week')
    await page.getByRole('button', { name: /Dentist appointment/ }).click()
    await expect(page.getByRole('dialog', { name: 'Dentist appointment' })).toBeVisible()
    await expectNoAxeViolations(page, `details dialog (${theme})`)
    await page.keyboard.press('Escape')
    await page.goto('/tasks?show=all')
    await page.getByRole('listitem', { name: 'Read chapter 5' }).getByRole('button', { name: 'Find times' }).click()
    await expect(page.getByRole('dialog', { name: 'Suggested times for Read chapter 5' })).toBeVisible()
    await expectNoAxeViolations(page, `plan preview (${theme})`)
    await page.keyboard.press('Escape')
    await page.getByRole('listitem', { name: 'Read chapter 5' }).getByRole('button', { name: 'Add time manually' }).click()
    const block = page.getByRole('dialog', { name: 'Schedule time for Read chapter 5' })
    // A time already in the past always triggers a warning, and with it the suggested alternatives.
    await block.getByLabel('Start time').fill('07:00')
    await block.getByLabel('End time').fill('08:30')
    await expect(block.getByRole('list', { name: 'Suggested alternatives' })).toBeVisible()
    await expectNoAxeViolations(page, `block dialog with alternatives (${theme})`)
  })
}

test('EVAL-3: choose the colorblind-friendly palette and high contrast with the keyboard; categories stay named', async ({ page }) => {
  await loadSampleWeek(page)
  await tabTo(page, page.getByRole('link', { name: 'Accessibility settings' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Accessibility')).toBeFocused()
  await tabTo(page, page.getByText('Colors and categories'))
  await page.keyboard.press('Enter')
  const palette = page.getByRole('region', { name: 'Color palette' })
  await tabTo(page, palette.getByRole('radio', { name: 'Default' }))
  await page.keyboard.press('ArrowDown')
  await expect(palette.getByRole('radio', { name: 'Colorblind-friendly' })).toBeChecked()
  // Presets are read-only: the colors are text, with no inputs.
  await expect(palette.getByRole('list', { name: 'Colorblind-friendly colors' })).toContainText('Homework: Burnt orange')
  await expect(palette.getByRole('textbox')).toHaveCount(0)
  await tabTo(page, palette.getByRole('button', { name: 'Save colors' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'Palette saved' })).toBeAttached()
  // The whole app follows the palette, not only the category colors.
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'colorblind')
  await tabTo(page, page.getByRole('switch', { name: 'High contrast' }), { backwards: true })
  await page.keyboard.press('Space')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast')

  await tabTo(page, nav(page).getByRole('link', { name: 'Today' }), { backwards: true })
  await page.keyboard.press('Enter')
  await tabTo(page, page.getByRole('radio', { name: 'Minimal' }))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Detailed' })).toBeChecked()
  const cards = page.locator('main .event-card')
  await expect(cards.first()).toBeVisible()
  for (const card of await cards.all()) await expect(card).toContainText(/(Class|Homework|Meetings|Personal|Exercise|Work|Other) · /)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast')
})

test('EVAL-4: the legend names each icon and color, and cards name their category', async ({ page }) => {
  await loadSampleWeek(page)
  await tabTo(page, page.getByText('Legend: icons, colors and labels'))
  await page.keyboard.press('Enter')
  const categories = page.getByRole('list', { name: 'Categories' })
  await expect(categories).toBeVisible()
  await expect(categories).toContainText('Class')
  await expect(categories).toContainText('Used by: Class')
  await expect(page.getByRole('list', { name: 'Item types' })).toContainText('Flexible task')
  await expect(page.getByRole('button', { name: /Class 1, 2\s*,\s*Class category/ }).first()).toBeVisible()
})

test('EVAL-5: find an event in each density and read its details', async ({ page }) => {
  await loadExampleData(page)
  await tabTo(page, nav(page).getByRole('link', { name: 'Calendar' }), { backwards: true })
  await page.keyboard.press('Enter')
  await tabTo(page, page.getByRole('radio', { name: 'Month' }))
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked()
  const dentist = page.getByRole('button', { name: /Dentist appointment/ })
  await expect(dentist).toBeVisible()
  await expect(page.getByText('Smile Dental, 2nd floor')).toHaveCount(0)

  await tabTo(page, nav(page).getByRole('link', { name: 'Today' }), { backwards: true })
  await page.keyboard.press('Enter')
  await tabTo(page, page.getByRole('radio', { name: 'Minimal' }))
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Balanced' })).toBeChecked()
  await page.goto('/calendar/week')
  await expect(page.getByText('Smile Dental, 2nd floor')).toBeVisible()

  await tabTo(page, dentist)
  await page.keyboard.press('Enter')
  const details = page.getByRole('dialog', { name: 'Dentist appointment' })
  await expect(details).toContainText('11:30 AM – 12:15 PM')
  await expect(details).toContainText('Personal')
  await expect(details).toContainText('Bring insurance card.')
  await page.keyboard.press('Escape')
  await expect(dentist).toBeFocused()
})

test('AT-16 / AT-17: week and priority filters say what they hide and reset with the keyboard', async ({ page }) => {
  await loadSampleWeek(page)
  await page.goto('/calendar/month')
  await expect(h1(page, 'Calendar')).toBeVisible()
  await tabTo(page, page.getByText('Filters', { exact: true }))
  await page.keyboard.press('Enter')
  const weeks = page.getByRole('group', { name: 'Weeks' })
  await tabTo(page, weeks.getByRole('checkbox').first())
  await page.keyboard.press('Space')
  const summary = page.getByRole('region', { name: 'Active filters' })
  await expect(summary).toContainText('Showing: Weeks of')
  await expect(page.getByText('Hidden by week filter')).toBeVisible()
  await tabTo(page, page.getByRole('checkbox', { name: 'All priorities' }), { backwards: true })
  await page.keyboard.press('Space')
  await expect(summary).toContainText('no priorities')
  await tabTo(page, summary.getByRole('button', { name: 'Reset filters' }))
  await page.keyboard.press('Enter')
  await expect(summary).toBeHidden()
  await expect(page.getByText('Hidden by week filter')).toHaveCount(0)
})

test('AT-35 / FR-024: switch to dark mode with the keyboard, keep it after a reload, and high contrast overrides it', async ({ page }) => {
  await loadSampleWeek(page)
  await tabTo(page, page.getByRole('link', { name: 'Accessibility settings' }))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Accessibility')).toBeFocused()
  const appearance = page.getByRole('group', { name: 'Appearance' })
  await tabTo(page, appearance.getByRole('radio', { name: 'Light' }))
  await page.keyboard.press('ArrowRight')
  await expect(appearance.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark')
  await expect(page.getByRole('status').filter({ hasText: 'Appearance set to Dark' })).toBeAttached()
  // The theme cross-fade (ThemeSync) outranks the test's zero-transition CSS; wait for it so axe sees final colors.
  await expect(page.locator('html')).not.toHaveClass(/theme-fading/)
  await expectNoAxeViolations(page, 'settings in dark mode')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark')

  await tabTo(page, page.getByRole('switch', { name: 'High contrast' }))
  await page.keyboard.press('Space')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast')
  // High contrast keeps the dark appearance (ADR-080).
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark')
  await expect(page.locator('html')).not.toHaveClass(/theme-fading/)
  await expectNoAxeViolations(page, 'dark high contrast')
})
