import { useId, useRef, useState, type SyntheticEvent } from 'react'
import { newId } from '../../core/model/ids'
import type { Id } from '../../core/model/types'
import { formatPlanBlock } from '../../core/scheduling/explain'
import { suggestPlans } from '../../core/scheduling/suggest'
import { formatMinutes, taskProgress } from '../../core/schedule/taskStatus'
import { addBlock, blockWarnings, moveBlock, type BlockWarning } from '../../core/services/blocks'
import { isValidLocalDate } from '../../core/time/calendarGrid'
import { addDaysToLocalDate, instantFromLocal, localDateOf, localTimeOf } from '../../core/time/dates'
import { formatShortDate, formatTime, formatTimeRange } from '../../core/time/format'
import { useAppSnapshot, useCommands, useNow, useToday } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { ErrorSummary } from '../../shared/ui/ErrorSummary'
import { Field } from '../../shared/ui/Field'
import { useAnnounce } from '../../shared/ui/useAnnounce'

const inputClass = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DEFAULT_BLOCK_MAX_MINUTES = 240

type Field = 'date' | 'startTime' | 'endTime'

function addMinutesToTime(time: string, minutes: number): string {
  const [h = 0, m = 0] = time.split(':').map(Number)
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Place or move one task block with the keyboard (FR-013, A11Y-010: no drag required). Warnings never block saving. */
export function BlockDialog({ taskId, blockId, onClose }: { taskId: Id; blockId?: Id; onClose: () => void }) {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const now = useNow()
  const today = useToday()
  const zone = snapshot.preferences.timeZone
  const idPrefix = useId()
  const fieldId = (f: Field) => `${idPrefix}-${f}`
  const startRef = useRef<HTMLInputElement>(null)

  const task = snapshot.flexibleTasks.find((t) => t.id === taskId)
  const progress = taskProgress(snapshot, taskId)
  const existing = blockId ? progress.blocks.find((b) => b.id === blockId) : undefined
  const existingMinutes = existing ? (Date.parse(existing.end) - Date.parse(existing.start)) / 60_000 : 0

  const [form, setForm] = useState(() => {
    if (existing) {
      const date = localDateOf(existing.start, zone)
      return { date, startTime: localTimeOf(existing.start, zone), endTime: localTimeOf(existing.end, zone), endsNextDay: localDateOf(existing.end, zone) > date }
    }
    const startTime = '09:00'
    const minutes = Math.max(15, Math.min(progress.remainingMinutes, DEFAULT_BLOCK_MAX_MINUTES))
    return { date: today, startTime, endTime: addMinutesToTime(startTime, minutes), endsNextDay: false }
  })
  const [attempt, setAttempt] = useState(0)
  const [serverErrors, setServerErrors] = useState<{ fieldId: string; message: string }[]>([])
  const [saving, setSaving] = useState(false)
  const update = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }))
    setServerErrors([])
  }

  const fieldErrors: Partial<Record<Field, string>> = {}
  if (!isValidLocalDate(form.date)) fieldErrors.date = 'Enter a valid date'
  if (!TIME.test(form.startTime)) fieldErrors.startTime = 'Enter a valid start time'
  if (!TIME.test(form.endTime)) fieldErrors.endTime = 'Enter a valid end time'
  const bounds =
    Object.keys(fieldErrors).length === 0
      ? {
          start: instantFromLocal(form.date, form.startTime, zone),
          end: instantFromLocal(form.endsNextDay ? addDaysToLocalDate(form.date, 1) : form.date, form.endTime, zone),
        }
      : null
  if (bounds && Date.parse(bounds.end) <= Date.parse(bounds.start)) fieldErrors.endTime = 'End time must be after start time'
  const valid = bounds !== null && Object.keys(fieldErrors).length === 0
  const shownErrors = attempt > 0 ? fieldErrors : {}
  const summary = [
    ...(['date', 'startTime', 'endTime'] as const).flatMap((f) => (shownErrors[f] ? [{ fieldId: fieldId(f), message: shownErrors[f] }] : [])),
    ...serverErrors,
  ]

  if (!task) {
    return (
      <Dialog open title="Task not found" onClose={onClose}>
        <p>This task no longer exists.</p>
      </Dialog>
    )
  }

  const minutes = valid ? Math.round((Date.parse(bounds.end) - Date.parse(bounds.start)) / 60_000) : 0
  const leftAfter = task.durationMinutes - (progress.scheduledMinutes - existingMinutes) - minutes
  const warnings: BlockWarning[] = valid ? blockWarnings(snapshot, taskId, bounds.start, bounds.end, now.toISOString(), blockId) : []

  function describe(w: BlockWarning): string[] {
    if (!task) return []
    switch (w.kind) {
      case 'overlap':
        return w.with.map((i) => `Overlaps ${i.title} (${formatTimeRange(i.start, i.end, zone)})`)
      case 'after-deadline':
        return [`Ends after the deadline (${formatShortDate(localDateOf(task.deadline, zone))}, ${formatTime(task.deadline, zone)})`]
      case 'before-earliest':
        return ['Starts before this task’s earliest start']
      case 'outside-window':
        return ['Outside your scheduling hours']
      case 'in-past':
        return ['Starts in the past']
      case 'exceeds-duration':
        return [`Schedules ${formatMinutes(w.overByMinutes)} more than this task needs`]
    }
  }

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setAttempt((n) => n + 1)
    if (!valid || !task) return
    setSaving(true)
    const ctx = warnings.length > 0 ? { now: now.toISOString(), acknowledgedRevision: snapshot.revision } : { now: now.toISOString() }
    const command = blockId ? moveBlock(blockId, bounds.start, bounds.end, ctx) : addBlock(taskId, bounds.start, bounds.end, newId(), ctx)
    const result = await run(command)
    setSaving(false)
    if (!result.ok) {
      if (Array.isArray(result.error)) {
        setServerErrors(result.error.map((issue) => ({ fieldId: fieldId(issue.path === 'endTime' || issue.path === 'date' ? issue.path : 'startTime'), message: issue.message })))
        setAttempt((n) => n + 1)
      } else {
        announce(describeFailure(result.error), 'assertive')
      }
      return
    }
    announce(blockId ? `Moved block for ${task.title}` : `Scheduled ${formatMinutes(minutes)} for ${task.title}`)
    onClose()
  }

  const warningLines = warnings.flatMap(describe)

  // Up to three same-length times from the chosen date on, when the typed time has problems (FR-013, SPEC §4.3).
  const alternatives = (() => {
    if (!valid || warnings.length === 0 || minutes <= 0) return []
    const from = new Date(Math.max(now.getTime(), Date.parse(instantFromLocal(form.date, '00:00', zone))))
    const result = suggestPlans(snapshot, taskId, from, { durationMinutes: minutes, limit: 6, ...(blockId && { excludeBlockId: blockId }) })
    return result.kind === 'plans' ? result.plans.flatMap((p) => (p.blocks.length === 1 && p.blocks[0] ? [p.blocks[0]] : [])).slice(0, 3) : []
  })()

  function chooseAlternative(block: { start: string; end: string }) {
    const date = localDateOf(block.start, zone)
    update({ date, startTime: localTimeOf(block.start, zone), endTime: localTimeOf(block.end, zone), endsNextDay: localDateOf(block.end, zone) > date })
    announce(`Filled in ${formatPlanBlock(block, zone)}`)
    startRef.current?.focus()
  }

  return (
    <Dialog open title={blockId ? 'Move block' : `Schedule time for ${task.title}`} onClose={onClose} initialFocusRef={startRef}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorSummary errors={summary} attempt={attempt} />
        <Field label="Date" id={fieldId('date')} error={shownErrors.date}>
          {(p) => <input {...p} type="date" value={form.date} onChange={(e) => { update({ date: e.target.value }) }} className={inputClass} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start time" id={fieldId('startTime')} error={shownErrors.startTime}>
            {(p) => <input {...p} ref={startRef} type="time" value={form.startTime} onChange={(e) => { update({ startTime: e.target.value }) }} className={inputClass} />}
          </Field>
          <Field label="End time" id={fieldId('endTime')} error={shownErrors.endTime}>
            {(p) => <input {...p} type="time" value={form.endTime} onChange={(e) => { update({ endTime: e.target.value }) }} className={inputClass} />}
          </Field>
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={form.endsNextDay} onChange={(e) => { update({ endsNextDay: e.target.checked }) }} className="size-6 accent-accent" />
          Ends the next day
        </label>

        {valid && (
          <p>
            This block is {formatMinutes(minutes)}.{' '}
            {leftAfter > 0 ? `${formatMinutes(leftAfter)} left after it.` : leftAfter === 0 ? 'That covers the rest of this task.' : ''}
          </p>
        )}

        <div role="status" className={warningLines.length > 0 ? 'rounded-lg border-2 border-line-control bg-muted-surface p-3' : ''}>
          {warningLines.length > 0 && (
            <>
              <p className="font-medium">Check before saving:</p>
              <ul className="list-disc pl-5">
                {warningLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        {alternatives.length > 0 && (
          <div>
            <p id={`${idPrefix}-alternatives`} className="font-medium">Suggested alternatives</p>
            <ul aria-labelledby={`${idPrefix}-alternatives`} className="mt-2 flex flex-col gap-2">
              {alternatives.map((block) => (
                <li key={block.start}>
                  <Button className="w-full justify-start text-left" onClick={() => { chooseAlternative(block) }}>
                    Use {formatPlanBlock(block, zone)}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {warningLines.length > 0 ? 'Save anyway' : 'Save block'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
