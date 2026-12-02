import { Loader2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { AppSnapshot } from '../../core/model/types'
import { formatMinutes } from '../../core/schedule/taskStatus'
import { createPlan, confirmPlan } from '../../core/services/schedule'
import type { ProposalResult, ScheduleMode, ScheduleRequest } from '../../core/scheduling/types'
import { focusFallback } from '../../shared/a11y/focus'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
import { useAppSnapshot, useCommands, useNow } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { CompareSchedules } from './CompareSchedules'
import { schedulable } from './model'
import { useScheduler, type SchedulerHandle } from './schedulerContext'
import { SchedulePreview } from './SchedulePreview'
import { StepHeading } from './StepHeading'

type Step = 'setup' | 'running' | 'results' | 'preview' | 'problem'
interface Session {
  proposal: ProposalResult
  request: ScheduleRequest
  snapshot: AppSnapshot
  now: Date
}

const MODES: { value: ScheduleMode; label: string; help: string }[] = [
  { value: 'keep', label: 'Keep existing schedule', help: 'Leaves every block you already have exactly where it is and only finds time for work that is still unscheduled.' },
  {
    value: 'reorganize',
    label: 'Reorganize flexible tasks',
    help: 'May move task blocks that start in the future to fit everything better. Fixed events, completed tasks and blocks that already started never move, and no task loses time it already has.',
  },
]

/**
 * Generate schedules (SPEC §4.4): choose a mode, wait for the background worker, compare validated options, preview one
 * and apply it. Generation and preview never write; Apply is one command with one Undo.
 */
export function ScheduleDialog({ onClose }: { onClose: () => void }) {
  const snapshot = useAppSnapshot()
  const { run, undo } = useCommands()
  const scheduler = useScheduler()
  const now = useNow()
  const announce = useAnnounce()
  const toast = useToast()
  const modeName = useId()
  const [mode, setMode] = useState<ScheduleMode>('keep')
  const [step, setStep] = useState<Step>('setup')
  const [session, setSession] = useState<Session | null>(null)
  const [selected, setSelected] = useState(0)
  const [problem, setProblem] = useState('')
  const [applying, setApplying] = useState(false)
  const handle = useRef<SchedulerHandle | null>(null)
  const latest = useRef(0)
  const firstRadio = useRef<HTMLInputElement>(null)
  const info = schedulable(snapshot, now)

  /** Stops any running request. Its reply, if it still arrives, is ignored because the id no longer matches. */
  function stop() {
    latest.current += 1
    handle.current?.cancel()
    handle.current = null
  }
  useEffect(
    () => () => {
      latest.current += 1
      handle.current?.cancel()
    },
    [],
  )

  function generate() {
    stop()
    const id = latest.current
    const request: ScheduleRequest = { mode }
    const startedWith = { snapshot, now }
    setStep('running')
    announce('Generating schedules')
    const started = scheduler.start({ snapshot, now: now.getTime(), request })
    handle.current = started
    void started.promise.then((out) => {
      if (latest.current !== id) return
      handle.current = null
      if (!out.ok) {
        setProblem(out.message)
        setStep('problem')
        announce(out.message, 'assertive')
        return
      }
      setSession({ proposal: out.proposal, request, ...startedWith })
      setSelected(0)
      setStep('results')
      const n = out.proposal.candidates.length
      announce(n === 0 ? 'No schedule options found' : `${String(n)} schedule ${n === 1 ? 'option' : 'options'} ready to compare`)
    })
  }

  function cancelRun() {
    stop()
    setStep('setup')
    announce('Generation cancelled')
  }

  function close() {
    stop()
    onClose()
  }

  async function apply() {
    const candidate = session?.proposal.candidates[selected]
    if (!session || !candidate || applying) return
    setApplying(true)
    const fail = (message: string) => {
      setApplying(false)
      setProblem(message)
      setStep('problem')
      announce(message, 'assertive')
    }
    const plan = createPlan(session.snapshot, session.now, session.request, candidate.candidate)
    if (!plan.ok) {
      fail('This schedule no longer fits your calendar. Generate schedules again.')
      return
    }
    const result = await run(confirmPlan(plan.value, { now }))
    if (!result.ok) {
      if (!Array.isArray(result.error)) {
        fail(`${describeFailure(result.error)} Generate schedules again.`)
        return
      }
      const path = result.error[0]?.path
      fail(
        path === 'plan.stale' || path === 'plan.duplicate'
          ? (result.error[0]?.message ?? '')
          : 'This schedule no longer fits your calendar, because something changed or time has passed. Generate schedules again.',
      )
      return
    }
    const added = candidate.metrics.proposedSessions
    const message = `Schedule applied: ${String(added)} ${added === 1 ? 'session' : 'sessions'} for ${String(candidate.metrics.fullyAccommodatedTasks)} ${candidate.metrics.fullyAccommodatedTasks === 1 ? 'task' : 'tasks'}.`
    toast({
      message,
      actionLabel: 'Undo',
      onAction: () => {
        void undo(result.value.revision).then((outcome) => {
          announce(outcome.ok ? 'Schedule removed' : describeFailure(outcome.error), outcome.ok ? 'polite' : 'assertive')
          if (document.activeElement === document.body) focusFallback()
        })
      },
    })
    onClose()
  }

  const chosen = session?.proposal.candidates[selected]
  return (
    <Dialog open title="Generate schedules" onClose={close} wide={step === 'results' || step === 'preview'} initialFocusRef={firstRadio}>
      {step === 'setup' && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            generate()
          }}
        >
          <div>
            <p>
              Outstanding flexible tasks: <strong>{info.tasks}</strong>
            </p>
            <p>
              Total remaining time: <strong>{formatMinutes(info.remainingMinutes)}</strong>
            </p>
            {info.movableOnly > 0 && <p className="text-sm text-ink-muted">Plus {info.movableOnly} fully scheduled {info.movableOnly === 1 ? 'task' : 'tasks'} that Reorganize can move.</p>}
            {info.overdue > 0 && <p className="text-sm text-ink-muted">{info.overdue} overdue {info.overdue === 1 ? 'task is' : 'tasks are'} not included.</p>}
          </div>
          <fieldset className="grid gap-3">
            <legend className="mb-1 font-medium">How should ClearCal treat your current schedule?</legend>
            {MODES.map((m, i) => (
              <div key={m.value} className="rounded-lg border border-line-control p-3">
                <label className="flex min-h-11 items-center gap-2 font-medium">
                  <input ref={i === 0 ? firstRadio : undefined} type="radio" name={modeName} value={m.value} checked={mode === m.value} aria-describedby={`${modeName}-${m.value}`} onChange={() => { setMode(m.value) }} className="size-6 accent-accent" />
                  {m.label}
                </label>
                <p id={`${modeName}-${m.value}`} className="ml-8 text-sm text-ink-muted">
                  {m.help}
                </p>
              </div>
            ))}
          </fieldset>
          <p>
            Time is only proposed inside your scheduling hours, or a task’s own hours if it has them.{' '}
            <Link to="/settings" className="text-accent underline">
              Review scheduling hours in Settings
            </Link>
            .
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button onClick={close}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!info.canGenerate}>
              Generate schedules
            </Button>
          </div>
        </form>
      )}
      {step === 'running' && (
        <div className="flex flex-col gap-4">
          <StepHeading>Generating schedules</StepHeading>
          <div role="status" className="flex items-center gap-3">
            <Loader2 aria-hidden="true" className="motion-safe:animate-spin" />
            <p>Looking for schedules that fit your calendar. This runs in the background and you can cancel at any time.</p>
          </div>
          <div className="flex justify-end">
            <Button onClick={cancelRun}>Cancel</Button>
          </div>
        </div>
      )}
      {step === 'results' && session && (
        <CompareSchedules
          proposal={session.proposal}
          snapshot={session.snapshot}
          onPreview={(i) => {
            setSelected(i)
            setStep('preview')
          }}
          onBack={() => { setStep('setup') }}
          onClose={close}
        />
      )}
      {step === 'preview' && session && chosen && (
        <SchedulePreview
          snapshot={session.snapshot}
          now={session.now}
          candidate={chosen}
          index={selected}
          applying={applying}
          onBack={() => { setStep('results') }}
          onCancel={close}
          onApply={() => void apply()}
        />
      )}
      {step === 'problem' && (
        <div className="flex flex-col gap-4">
          <StepHeading>This schedule could not be used</StepHeading>
          <p role="alert">{problem}</p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button onClick={close}>Close</Button>
            <Button variant="primary" onClick={generate}>
              Generate schedules again
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
