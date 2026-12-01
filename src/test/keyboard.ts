import type { UserEvent } from '@testing-library/user-event'

function accessibleLabel(el: Element): string {
  const labelledBy = el.getAttribute('aria-labelledby')
  if (labelledBy) return labelledBy.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
  const ariaLabel = el.getAttribute('aria-label')
  if (ariaLabel) return ariaLabel
  const label = el instanceof HTMLInputElement ? el.labels?.[0]?.textContent : null
  return label ?? el.textContent
}

/** Press Tab until the focused element's name matches. Fails after 50 presses (a likely keyboard trap or missing control). */
export async function tabTo(user: UserEvent, name: RegExp): Promise<HTMLElement> {
  for (let i = 0; i < 50; i++) {
    await user.tab()
    const active = document.activeElement
    if (active instanceof HTMLElement && active !== document.body && name.test(accessibleLabel(active).trim())) return active
  }
  throw new Error(`Could not reach an element named ${String(name)} with Tab`)
}
