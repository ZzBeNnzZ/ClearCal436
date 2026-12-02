import { expect, test as base } from '@playwright/test'

export { expect }
export type { Locator, Page } from '@playwright/test'

/**
 * Every spec uses this `test`. Animations are switched off with injected test CSS so axe and layout checks never see a
 * half-faded card or dialog (the app itself has no test hooks). Motion specs opt in with `test.use({ motion: true })`.
 */
export const test = base.extend<{ motion: boolean }>({
  motion: [false, { option: true }],
  page: async ({ page, motion }, use) => {
    if (!motion) {
      await page.addInitScript(() => {
        const style = document.createElement('style')
        style.textContent =
          '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important}' +
          '::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation-duration:0s!important;animation-delay:0s!important}'
        document.addEventListener('DOMContentLoaded', () => { document.head.append(style) })
      })
    }
    await use(page)
  },
})
