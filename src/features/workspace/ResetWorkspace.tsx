import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { WorkspaceSeed } from '../../state/context'
import { useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { Button } from '../../shared/ui/Button'
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog'
import { useAnnounce } from '../../shared/ui/useAnnounce'

const COPY: Record<WorkspaceSeed, { button: string; title: string; message: string }> = {
  demo: {
    button: 'Reset To Sample Week',
    title: 'Reset to the sample week?',
    message: 'This replaces everything in this browser with the fictional sample week. Your current data is copied to a backup slot first.',
  },
  example: {
    button: 'Reset To Example Data',
    title: 'Reset to example data?',
    message: 'This replaces everything in this browser with example events around this week, for exploring ClearCal. Your current data is copied to a backup slot first.',
  },
  empty: {
    button: 'Reset To Empty',
    title: 'Reset to an empty calendar?',
    message: 'This removes all calendars, events and tasks from this browser. Your current data is copied to a backup slot first.',
  },
}

/** Study and demo reset (FR-023, AT-24). Always confirmed. */
export function ResetWorkspace() {
  const { startWorkspace } = useCommands()
  const announce = useAnnounce()
  const navigate = useNavigate()
  const [pending, setPending] = useState<WorkspaceSeed | null>(null)

  async function reset(seed: WorkspaceSeed) {
    setPending(null)
    const result = await startWorkspace(seed)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    announce('Workspace reset')
    void navigate('/today')
  }

  return (
    <section aria-labelledby="reset-heading" className="rounded-xl border border-line bg-card p-5">
      <h2 id="reset-heading" className="text-xl font-semibold">
        Reset workspace
      </h2>
      <p className="mt-1 text-ink-muted">Use these before each study session to start from the same state.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {(['demo', 'example', 'empty'] as const).map((seed) => (
          <Button
            key={seed}
            variant={seed === 'empty' ? 'danger' : 'secondary'}
            onClick={() => {
              setPending(seed)
            }}
          >
            {COPY[seed].button}
          </Button>
        ))}
      </div>
      {pending && (
        <ConfirmDialog
          open
          title={COPY[pending].title}
          message={COPY[pending].message}
          confirmLabel={COPY[pending].button}
          destructive
          onCancel={() => {
            setPending(null)
          }}
          onConfirm={() => void reset(pending)}
        />
      )}
    </section>
  )
}
