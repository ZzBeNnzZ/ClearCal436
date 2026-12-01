import type { ReactNode } from 'react'
import { usePageTitle } from '../a11y/usePageTitle'

/** The single h1 of a page. Also sets the document title. Focus target after navigation (tabIndex -1). */
export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="mb-6 flex flex-col gap-1">
      <h1 tabIndex={-1} className="text-3xl font-semibold tracking-tight text-ink">
        {title}
      </h1>
      {children && <p className="text-ink-muted">{children}</p>}
    </div>
  )
}
