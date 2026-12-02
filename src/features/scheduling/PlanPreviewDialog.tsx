import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { newId } from '../../core/model/ids'
import type { Id } from '../../core/model/types'
import { confirmPlan, rescheduleBlock } from '../../core/scheduling/confirm'
import { formatDeadline, formatPlanBlock } from '../../core/scheduling/explain'
import { HORIZON_WEEKS, PLAN_PAGE_SIZE, suggestPlans, type SuggestedPlan } from '../../core/scheduling/suggest'
import { formatMinutes, taskProgress } from '../../core/schedule/taskStatus'
import { allowTaskSplit } from '../../core/services/tasks'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useAppSnapshot, useCommands, useNow } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { NoPlanPanel } from './NoPlanPanel'
import { useConfirmWithUndo } from './useConfirmWithUndo'

export interface PlanPreviewProps {
  taskId: Id
  /** Reschedule mode: find a new time for this block (same length) and replace it on confirm. */
  blockId?: Id
  onClose: () => void
  onScheduleManually: () => void
  /** Opens the task editor; supplied by the caller so this feature does not depend on the editor. */
  onEditTask?: () => void
}

function planLabel(plan: SuggestedPlan, index: number, zone: string): string {
  const what = plan.blocks.length === 1
    ? formatPlanBlock(plan.blocks[0] as SuggestedPlan['blocks'][number], zone)
    : `${String(plan.blocks.length)} blocks, ${formatMinutes(plan.totalMinutes)} total`
  return `Suggestion ${String(index + 1)}: ${what}`
}

/**
 * Ranked suggestions for one task (FR-011–013, SPEC §2.5, §4.4). Suggestions never write: only "Add to
 * calendar" runs a command, which revalidates against the latest snapshot. Plans are a native radio group.
 */
export function PlanPreviewDialog({ taskId, blockId, onClose, onScheduleManually, onEditTask }: PlanPreviewProps) {
  const snapshot = useAppSnapshot()
  const clock = useNow()
  const { run, reload } = useCommands()
  const announce = useAnnounce()
  const confirmWithUndo = useConfirmWithUndo()
  const zone = snapshot.preferences.timeZone
  const name = useId()
  const optionId = (index: number) => `${name}-option-${String(index)}`

  const [now, setNow] = useState(clock)
  // Suggestions stay tied to the snapshot they were made from, so they never change while the user reads them.
  // Confirming revalidates against the latest snapshot; on failure the basis is refreshed in view of the user.
  const [basis, setBasis] = useState(snapshot)
  const [syncPending, setSyncPending] = useState(false)
  if (syncPending) {
    setSyncPending(false)
    if (snapshot !== basis) setBasis(snapshot)
  }
  const [limit, setLimit] = useState(PLAN_PAGE_SIZE)
  const [relax, setRelax] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [alert, setAlert] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [focusIndex, setFocusIndex] = useState<{ index: number; nonce: number } | null>(null)
  const nonce = useRef(0)

  const task = basis.flexibleTasks.find((t) => t.id === taskId)
  const block = blockId ? basis.taskBlocks.find((b) => b.id === blockId) : undefined
  const blockMinutes = block ? Math.round((Date.parse(block.end) - Date.parse(block.start)) / 60_000) : undefined
  const result = useMemo(
    () => suggestPlans(basis, taskId, now, {
      limit,
      ...(relax && { relax: 'whole-day' as const }),
      ...(blockId && blockMinutes !== undefined && { durationMinutes: blockMinutes, excludeBlockId: blockId }),
    }),
    [basis, taskId, now, limit, relax, blockId, blockMinutes],
  )
  const plans = result.kind === 'plans' ? result.plans : []
  const selected = plans.find((p) => p.id === selectedId) ?? plans[0]

  useEffect(() => {
    if (focusIndex) document.getElementById(optionId(focusIndex.index))?.focus()
    // optionId is derived from a stable useId value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusIndex])
  const focusOption = (index: number) => {
    nonce.current += 1
    setFocusIndex({ index, nonce: nonce.current })
  }

  if (!task || (blockId && !block)) {
    return (
      <Dialog open title="Task not found" onClose={onClose}>
        <p>This task or block no longer exists.</p>
      </Dialog>
    )
  }

  const required = blockMinutes ?? taskProgress(basis, taskId).remainingMinutes
  const summary = `${blockId ? 'Block of' : 'Needs'} ${formatMinutes(required)} · due ${formatDeadline(task.deadline, zone)}`

  async function addToCalendar() {
    if (!selected || pending || !task) return
    setPending(true)
    const ctx = { now: clock.toISOString(), newIds: selected.blocks.map(() => newId()), allowRelaxed: relax }
    const command = blockId ? rescheduleBlock(blockId, selected, ctx) : confirmPlan(selected, ctx)
    const count = selected.blocks.length
    const message = blockId
      ? `Moved ${task.title} to ${formatPlanBlock(selected.blocks[0] as SuggestedPlan['blocks'][number], zone)}`
      : `Added ${String(count)} ${count === 1 ? 'block' : 'blocks'} for ${task.title}`
    const outcome = await confirmWithUndo(command, message)
    setPending(false)
    if (outcome.ok) {
      onClose()
      return
    }
    const failure = outcome.error
    if (!Array.isArray(failure) && failure.code === 'conflict') {
      // Another tab saved first: load the latest calendar, then rebuild the suggestions from it.
      await reload()
      setAlert('Your calendar changed. The suggestions are updated.')
    } else {
      setAlert(Array.isArray(failure) ? `${failure[0]?.message ?? 'This time no longer works.'} The suggestions are updated.` : describeFailure(failure))
    }
    setSelectedId(null)
    setNow(clock)
    setSyncPending(true)
    focusOption(0)
  }

  async function allowSplitting() {
    if (!task) return
    const outcome = await run(allowTaskSplit(task.id, clock.toISOString()))
    if (!outcome.ok) {
      announce(describeFailure(outcome.error), 'assertive')
      return
    }
    announce(`Splitting allowed for ${task.title}`)
    setBasis(outcome.value)
    focusOption(0)
  }

  function showMore() {
    const firstNew = plans.length
    setLimit((l) => l + PLAN_PAGE_SIZE)
    announce('More options added')
    focusOption(firstNew)
  }

  const title = `Suggested times for ${task.title}`
  const description = 'Suggestions only. Nothing is added until you confirm.'

  if (result.kind === 'already-scheduled' || result.kind === 'unavailable') {
    return (
      <Dialog open title={title} onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
        <p>{result.kind === 'unavailable' ? result.message : 'This task already has all its time scheduled.'}</p>
      </Dialog>
    )
  }

  return (
    <Dialog
      open
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          {onEditTask && <Button onClick={onEditTask}>Change preferences</Button>}
          <Button onClick={onClose}>Cancel</Button>
          {selected && (
            <Button variant="primary" disabled={pending} onClick={() => void addToCalendar()}>
              {blockId ? 'Move to this time' : 'Add to calendar'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="font-medium">{summary}</p>
        {alert && <p role="alert" className="rounded-lg border-2 border-danger p-3">{alert}</p>}
        {relax && <p className="rounded-lg bg-muted-surface p-3">Showing times outside your usual hours too.</p>}
        {result.kind === 'none' ? (
          <NoPlanPanel
            diagnosis={result.diagnosis}
            onAllowSplit={() => void allowSplitting()}
            onWidenHours={() => { setRelax(true); focusOption(0) }}
            onEditTask={onEditTask}
            onScheduleManually={onScheduleManually}
          />
        ) : (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 font-semibold">Choose a plan</legend>
            {plans.map((plan, index) => (
              <div key={plan.id} className="rounded-lg border border-line-control p-3">
                <label className="flex min-h-11 items-start gap-3">
                  <input
                    type="radio"
                    id={optionId(index)}
                    name={name}
                    value={plan.id}
                    checked={plan.id === selected?.id}
                    onChange={() => { setSelectedId(plan.id) }}
                    aria-describedby={`${optionId(index)}-description`}
                    className="mt-1 size-6 shrink-0 accent-accent"
                  />
                  <span className="font-medium">{planLabel(plan, index, zone)}</span>
                </label>
                <p id={`${optionId(index)}-description`} className="mt-1 pl-9 text-sm text-ink-muted">{plan.description}</p>
              </div>
            ))}
            {result.hasMore && <Button className="self-start" onClick={showMore}>Show more options</Button>}
            {!result.hasMore && result.horizonCapped && <p className="text-sm">Searched the next {HORIZON_WEEKS} weeks.</p>}
          </fieldset>
        )}
        {result.kind === 'plans' && <Button variant="quiet" className="self-start" onClick={onScheduleManually}>Schedule manually instead</Button>}
      </div>
    </Dialog>
  )
}
