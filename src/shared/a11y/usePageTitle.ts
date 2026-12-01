import { useEffect } from 'react'

/** Every page sets a unique document title: "<Page> · ClearCal" (WCAG 2.4.2). */
export function usePageTitle(page: string): void {
  useEffect(() => {
    document.title = `${page} · ClearCal`
  }, [page])
}
