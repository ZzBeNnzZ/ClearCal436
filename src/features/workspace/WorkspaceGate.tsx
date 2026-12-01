import type { ReactNode } from 'react'
import { useAppStore } from '../../state/hooks'
import { StorageErrorScreen } from './StorageErrorScreen'
import { WelcomeChoice } from './WelcomeChoice'

/** Shows setup, recovery or loading states until the workspace is ready, then the app. */
export function WorkspaceGate({ children, onContinueWithoutSaving }: { children: ReactNode; onContinueWithoutSaving: () => void }) {
  const { status, error } = useAppStore()
  if (status === 'loading') {
    return (
      <main id="main-content" className="p-8">
        <p role="status">Loading your calendar…</p>
      </main>
    )
  }
  if (status === 'needs-setup') return <WelcomeChoice />
  if (status === 'error' && error) return <StorageErrorScreen error={error} onContinueWithoutSaving={onContinueWithoutSaving} />
  return <>{children}</>
}
