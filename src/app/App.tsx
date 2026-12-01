import { useState } from 'react'
import { createBrowserRouter, createMemoryRouter, RouterProvider } from 'react-router'
import type { CalendarRepository } from '../data/repository/CalendarRepository'
import { createRepository } from '../data/repository/createRepository'
import { WorkspaceGate } from '../features/workspace'
import { AnnouncerProvider } from '../shared/ui/Announcer'
import { ToastProvider } from '../shared/ui/Toast'
import { AppStoreProvider } from '../state/AppStore'
import { routes } from './routes'

export interface AppProps {
  /** Defaults to LocalStorage. Tests pass a MemoryRepository. */
  repository?: CalendarRepository
  /** Defaults to the browser's zone. */
  timeZone?: string
  /** When given, uses an in-memory router (tests). Otherwise the browser URL. */
  initialEntries?: string[]
}

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function App({ repository: given, timeZone = browserTimeZone(), initialEntries }: AppProps) {
  const [repository, setRepository] = useState<CalendarRepository>(() => given ?? createRepository({ kind: 'local' }, { timeZone }))
  const [router] = useState(() => (initialEntries ? createMemoryRouter(routes, { initialEntries }) : createBrowserRouter(routes)))

  return (
    <AnnouncerProvider>
      <ToastProvider>
        <AppStoreProvider repository={repository}>
          <WorkspaceGate
            onContinueWithoutSaving={() => {
              setRepository(createRepository({ kind: 'memory' }, { timeZone }))
            }}
          >
            <RouterProvider router={router} />
          </WorkspaceGate>
        </AppStoreProvider>
      </ToastProvider>
    </AnnouncerProvider>
  )
}
