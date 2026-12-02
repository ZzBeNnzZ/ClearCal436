import { useState } from 'react'
import { createBrowserRouter, createMemoryRouter, RouterProvider } from 'react-router'
import { localDateOf } from '../core/time/dates'
import type { CalendarRepository } from '../data/repository/CalendarRepository'
import { createRepository } from '../data/repository/createRepository'
import { SchedulerContext, workerScheduler, type Scheduler } from '../features/scheduling'
import { WorkspaceGate } from '../features/workspace'
import { AnnouncerProvider } from '../shared/ui/Announcer'
import { ToastProvider } from '../shared/ui/Toast'
import { AppStoreProvider } from '../state/AppStore'
import { ClockProvider } from '../state/clock'
import { AppearanceApplier } from './AppearanceApplier'
import { routes } from './routes'

export interface AppProps {
  /** Defaults to LocalStorage. Tests pass a MemoryRepository. */
  repository?: CalendarRepository
  /** Defaults to the browser's zone. */
  timeZone?: string
  /** When given, uses an in-memory router (tests). Otherwise the browser URL. */
  initialEntries?: string[]
  /** Injectable clock; tests pin it. */
  now?: () => Date
  /** Runs schedule generation. Defaults to a Web Worker; tests pass an in-process one. */
  scheduler?: Scheduler
}

const systemNow = () => new Date()

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function App({ repository: given, timeZone = browserTimeZone(), initialEntries, now = systemNow, scheduler = workerScheduler }: AppProps) {
  const today = () => localDateOf(now().toISOString(), timeZone)
  const [repository, setRepository] = useState<CalendarRepository>(() => given ?? createRepository({ kind: 'local' }, { timeZone, today }))
  const [router] = useState(() => (initialEntries ? createMemoryRouter(routes, { initialEntries }) : createBrowserRouter(routes)))

  return (
    <ClockProvider now={now}>
      <AnnouncerProvider>
        <ToastProvider>
          <AppStoreProvider repository={repository}>
            <AppearanceApplier />
            <WorkspaceGate
              onContinueWithoutSaving={() => {
                setRepository(createRepository({ kind: 'memory' }, { timeZone, today }))
              }}
            >
              <SchedulerContext.Provider value={scheduler}>
                <RouterProvider router={router} />
              </SchedulerContext.Provider>
            </WorkspaceGate>
          </AppStoreProvider>
        </ToastProvider>
      </AnnouncerProvider>
    </ClockProvider>
  )
}
