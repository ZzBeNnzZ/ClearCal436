import type { MouseEvent } from 'react'

/** First focusable element on every page (A11Y-002). Visible only when focused. */
export function SkipLink({ targetId }: { targetId: string }) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    const target = document.getElementById(targetId)
    if (!target) return
    event.preventDefault()
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
    target.focus()
  }
  return (
    <a
      href={`#${targetId}`}
      onClick={onClick}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:font-medium focus:text-accent focus:shadow"
    >
      Skip to main content
    </a>
  )
}
