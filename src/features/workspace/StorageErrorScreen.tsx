import { useState } from 'react'
import type { RepositoryError } from '../../state/context'
import { useCommands } from '../../state/hooks'
import { Button } from '../../shared/ui/Button'
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog'
import { PageHeading } from '../../shared/ui/PageHeading'

export interface StorageErrorScreenProps {
  error: RepositoryError
  onContinueWithoutSaving: () => void
}

function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

/** Recovery for unreadable or blocked storage (FR-020). Never overwrites saved data without an explicit choice. */
export function StorageErrorScreen({ error, onContinueWithoutSaving }: StorageErrorScreenProps) {
  const { startWorkspace, reload } = useCommands()
  const [confirming, setConfirming] = useState(false)
  const raw = 'raw' in error && typeof error.raw === 'string' ? error.raw : null

  if (error.code === 'corrupt') {
    return (
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl px-4 py-12">
        <PageHeading title="Your saved calendar could not be read">
          The data saved in this browser is damaged or comes from a newer version of ClearCal. It has not been changed.
        </PageHeading>
        <ol className="mb-6 list-decimal space-y-2 pl-6 text-ink">
          <li>Download the damaged data so nothing is lost.</li>
          <li>Start over with an empty calendar, or import a backup later.</li>
        </ol>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="primary"
            onClick={() => {
              if (raw !== null) downloadText('clearcal-damaged-data.json', raw)
            }}
          >
            Download The Damaged Data
          </Button>
          <Button
            onClick={() => {
              setConfirming(true)
            }}
          >
            Start Over
          </Button>
        </div>
        <ConfirmDialog
          open={confirming}
          title="Start over with an empty calendar?"
          message="The damaged data is copied to a backup slot in this browser first, but download it if you want to keep it."
          confirmLabel="Start over"
          destructive
          onCancel={() => {
            setConfirming(false)
          }}
          onConfirm={() => {
            setConfirming(false)
            void startWorkspace('empty')
          }}
        />
      </main>
    )
  }

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl px-4 py-12">
      <PageHeading title="ClearCal cannot save in this browser">{error.message}</PageHeading>
      <p className="mb-6 text-ink">
        Private browsing or strict privacy settings can block storage. You can keep using ClearCal, but changes will be lost when you close this tab.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={onContinueWithoutSaving}>
          Continue Without Saving
        </Button>
        <Button onClick={() => void reload()}>Try again</Button>
      </div>
    </main>
  )
}
