import { useState } from 'react'
import { createBrowserRouter, createMemoryRouter, RouterProvider } from 'react-router'
import { localDateOf } from '../core/time/dates'
import type { CalendarRepository } from '../data/repository/CalendarRepository'
import { createRepository } from '../data/repository/createRepository'
import { WorkspaceGate } from '../features/workspace'
import { AnnouncerProvider } from '../shared/ui/Announcer'
import { ToastProvider } from '../shared/ui/Toast'
import { AppStoreProvider } from '../state/AppStore'
import { ClockProvider } from '../state/clock'
import { routes } from './routes'
import { ThemeSync } from './ThemeSync'

export interface AppProps {
  /** Defaults to LocalStorage. Tests pass a MemoryRepository. */
  repository?: CalendarRepository
  /** Defaults to the browser's zone. */
  timeZone?: string
  /** When given, uses an in-memory router (tests). Otherwise the browser URL. */
  initialEntries?: string[]
  /** Injectable clock; tests pin it. */
  now?: () => Date
}

const systemNow = () => new Date()

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function App({ repository: given, timeZone = browserTimeZone(), initialEntries, now = systemNow }: AppProps) {
  const today = () => localDateOf(now().toISOString(), timeZone)
  const [repository, setRepository] = useState<CalendarRepository>(() => given ?? createRepository({ kind: 'local' }, { timeZone, today }))
  const [router] = useState(() => (initialEntries ? createMemoryRouter(routes, { initialEntries }) : createBrowserRouter(routes)))

  return (
    <ClockProvider now={now}>
      <AnnouncerProvider>
        <ToastProvider>
          <AppStoreProvider repository={repository}>
            <ThemeSync />
            <WorkspaceGate
              onContinueWithoutSaving={() => {
                setRepository(createRepository({ kind: 'memory' }, { timeZone, today }))
              }}
            >
              <RouterProvider router={router} />
            </WorkspaceGate>
          </AppStoreProvider>
        </ToastProvider>
      </AnnouncerProvider>
    </ClockProvider>
  )
}
