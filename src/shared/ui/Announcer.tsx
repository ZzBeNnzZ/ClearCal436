import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnnouncerContext, type Announce, type Politeness } from './announcerContext'

const REANNOUNCE_DELAY_MS = 50

/**
 * One pair of live regions for the whole app (CLAUDE.md §3.3): polite for status, assertive only for blocking errors.
 * Regions are cleared first, then filled on the next tick, so repeating the same message is still announced.
 */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Record<Politeness, string>>({ polite: '', assertive: '' })
  const timers = useRef<number[]>([])

  useEffect(() => {
    const pending = timers.current
    return () => {
      pending.forEach((t) => {
        window.clearTimeout(t)
      })
    }
  }, [])

  const announce = useCallback<Announce>((message, politeness = 'polite') => {
    setMessages((m) => ({ ...m, [politeness]: '' }))
    timers.current.push(
      window.setTimeout(() => {
        setMessages((m) => ({ ...m, [politeness]: message }))
      }, REANNOUNCE_DELAY_MS),
    )
  }, [])

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div className="sr-only">
        <div role="status" aria-live="polite" aria-atomic="true">
          {messages.polite}
        </div>
        <div role="alert" aria-live="assertive" aria-atomic="true">
          {messages.assertive}
        </div>
      </div>
    </AnnouncerContext.Provider>
  )
}
