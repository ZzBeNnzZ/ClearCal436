import { useEffect, useState, type ReactNode } from 'react'
import { ClockContext } from './clockContext'

const MINUTE = 60_000

/** Injectable clock (tests pin it). Re-renders once a minute so "now" markers stay current. */
export function ClockProvider({ now, children }: { now: () => Date; children: ReactNode }) {
  const [current, setCurrent] = useState(now)
  useEffect(() => {
    const id = window.setInterval(() => {
      setCurrent(now())
    }, MINUTE)
    return () => {
      window.clearInterval(id)
    }
  }, [now])
  return <ClockContext.Provider value={current}>{children}</ClockContext.Provider>
}
