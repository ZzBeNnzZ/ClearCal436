import { useId, useState, type SyntheticEvent } from 'react'
import type { TimeWindow } from '../../../core/model/types'
import { setSchedulingWindows, validateWindows } from '../../../core/services/preferences'
import { useAppSnapshot, useCommands } from '../../../state/hooks'
import { describeFailure } from '../../../state/messages'
import { Button } from '../../../shared/ui/Button'
import { ErrorSummary } from '../../../shared/ui/ErrorSummary'
import { useAnnounce } from '../../../shared/ui/useAnnounce'
import { windowSummary } from './windowIds'
import { WindowsEditor } from './WindowsEditor'

/** Default hours ClearCal may suggest task times in (FR-010). Changes apply only on "Save scheduling hours". */
export function SchedulingWindowsSection() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const idPrefix = useId()
  const [draft, setDraft] = useState<TimeWindow[]>(() => snapshot.preferences.schedulingWindows.map((w) => ({ ...w })))
  const [attempt, setAttempt] = useState(0)

  const errors = attempt > 0 ? validateWindows(draft) : {}

  async function save(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setAttempt((n) => n + 1)
    if (Object.keys(validateWindows(draft)).length > 0) return
    const result = await run(setSchedulingWindows(draft))
    if (result.ok) {
      setAttempt(0)
      announce('Scheduling hours saved')
    } else {
      announce(describeFailure(result.error), 'assertive')
    }
  }

  function cancel() {
    setDraft(snapshot.preferences.schedulingWindows.map((w) => ({ ...w })))
    setAttempt(0)
  }

  return (
    <section aria-labelledby="windows-heading" className="rounded-xl border border-line bg-card p-5">
      <h2 id="windows-heading" className="text-xl font-semibold">
        When can ClearCal suggest times?
      </h2>
      <p className="mt-1 mb-4 text-ink-muted">Suggested task times stay inside these hours. Each task can use its own hours instead.</p>
      <form noValidate onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
        <ErrorSummary errors={windowSummary(idPrefix, errors)} attempt={attempt} />
        <WindowsEditor idPrefix={idPrefix} windows={draft} errors={errors} onChange={setDraft} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary">
            Save Scheduling Hours
          </Button>
          <Button onClick={cancel}>Cancel</Button>
        </div>
      </form>
    </section>
  )
}
