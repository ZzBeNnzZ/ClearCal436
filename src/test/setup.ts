import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// findBy*/waitFor default to 1 s, too short for whole-app renders under parallel load.
configure({ asyncUtilTimeout: 3_000 })

afterEach(() => {
  cleanup()
})

// jsdom has no HTMLDialogElement.showModal/close. Minimal polyfill: toggles `open` and fires `close`.
if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal !== 'function') {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}

// jsdom has no matchMedia. Default to a desktop viewport; tests can call setViewportNarrow(true).
let narrowViewport = false
export function setViewportNarrow(narrow: boolean): void {
  narrowViewport = narrow
}
// The test device prefers light unless a test calls setDeviceDark(true) before rendering (FR-024).
let deviceDark = false
export function setDeviceDark(dark: boolean): void {
  deviceDark = dark
}
afterEach(() => {
  narrowViewport = false
  deviceDark = false
})
if (typeof window !== 'undefined') Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) =>
    ({
      matches: query.includes('prefers-color-scheme') ? query.includes('dark') === deviceDark : query.includes('max-width') ? narrowViewport : !narrowViewport,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList,
})
