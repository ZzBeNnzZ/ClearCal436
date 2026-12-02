import { useId, useRef, useState, type SyntheticEvent } from 'react'
import type { EventAgendaItem } from '../../core/agenda/agenda'
import { newId } from '../../core/model/ids'
import type { Id, LocalDate } from '../../core/model/types'
import {
  createEvent,
  draftFromEvent,
  emptyDraft,
  findOverlaps,
  previewSeriesUpdate,
  updateEvent,
  validateEventDraft,
  type EditScope,
  type EventDraft,
  type EventField,
} from '../../core/services/events'
import { createTask, emptyTaskDraft, taskDraftFrom, totalTaskMinutes, updateTask, validateTaskDraft, type TaskDraft } from '../../core/services/tasks'
import { addDaysToLocalDate, instantFromLocal } from '../../core/time/dates'
import { formatShortDate, formatTimeRange } from '../../core/time/format'
import { isValidLocalDate } from '../../core/time/calendarGrid'
import { taskProgress } from '../../core/schedule/taskStatus'
import { useAppSnapshot, useCommands, useNow, useToday } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { ErrorSummary } from '../../shared/ui/ErrorSummary'
import { Field } from '../../shared/ui/Field'
import { SegmentedControl } from '../../shared/ui/SegmentedControl'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { WindowsEditor, windowSummary } from '../settings'
import { ChooseBlocksStep } from './components/ChooseBlocksStep'
import { keptMinutes } from './components/keptMinutes'
import { RepeatFields } from './components/RepeatFields'
import { inputClass, SharedFields, type SharedValues } from './components/SharedFields'
import { TaskFields, TaskMoreFields } from './components/TaskFields'
import type { ItemType } from './editorContext'

export type EditorTarget =
  | { mode: 'create'; date: LocalDate; type: ItemType }
  | { mode: 'edit-event'; item: EventAgendaItem }
  | { mode: 'edit-task'; taskId: Id }

const EVENT_FIELD_ORDER: EventField[] = ['title', 'calendarId', 'categoryId', 'date', 'endDate', 'startTime', 'endTime', 'repeat.interval', 'repeat.weekdays', 'repeat.date', 'repeat.count']
const TASK_FIELD_ORDER = ['title', 'calendarId', 'categoryId', 'durationHours', 'durationMinutes', 'deadlineDate', 'deadlineTime', 'earliestDate', 'earliestTime']
const TYPE_OPTIONS = [
  { value: 'fixed', label: 'Fixed event' },
  { value: 'flexible', label: 'Flexible task' },
] as const satisfies readonly { value: ItemType; label: string }[]

function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)
}

const splitTags = (text: string) => text.split(',').map((t) => t.trim()).filter(Boolean)

/**
 * Add or edit a fixed event or a flexible task (FR-006, FR-007, FR-009, SPEC §2.4). Only the active type's fields are
 * shown; shared fields keep their values when switching. Typed input is never lost on validation failure.
 */
export function EventEditorDialog({ target, onClose, onFindTimes }: { target: EditorTarget; onClose: () => void; onFindTimes?: (taskId: Id) => void }) {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const now = useNow()
  const today = useToday()
  const zone = snapshot.preferences.timeZone
  const idPrefix = useId()
  const fieldId = (f: string) => `${idPrefix}-${f.replaceAll('.', '-')}`
  const titleRef = useRef<HTMLInputElement>(null)
  // Which submit button was used; "Save and find times" opens suggestions after a successful save (FR-011).
  const findAfterSave = useRef(false)

  // ---- What is being edited
  const editingEvent = target.mode === 'edit-event' ? target.item : null
  const baseEvent = editingEvent ? snapshot.fixedEvents.find((e) => e.id === editingEvent.occurrence.eventId) : undefined
  const isRecurring = baseEvent?.recurrence !== undefined
  const seriesDraft = baseEvent ? draftFromEvent(baseEvent, null, zone) : null
  const editingTask = target.mode === 'edit-task' ? snapshot.flexibleTasks.find((t) => t.id === target.taskId) : undefined

  // ---- Drafts (both kept so switching type never loses input)
  const [type, setType] = useState<ItemType>(target.mode === 'create' ? target.type : target.mode === 'edit-task' ? 'flexible' : 'fixed')
  const [eventDraft, setEventDraft] = useState<EventDraft>(() => {
    if (target.mode === 'create') return emptyDraft(target.date, snapshot)
    if (target.mode === 'edit-event' && baseEvent) return draftFromEvent(baseEvent, isRecurring ? target.item.occurrence : null, zone)
    return emptyDraft(today, snapshot)
  })
  const [taskDraft, setTaskDraft] = useState<TaskDraft>(() => (editingTask ? taskDraftFrom(editingTask, zone) : emptyTaskDraft(today, snapshot)))
  const [tagsText, setTagsText] = useState((editingTask?.tags ?? eventDraft.tags).join(', '))
  const [categoryTouched, setCategoryTouched] = useState(target.mode !== 'create')
  const [scope, setScope] = useState<EditScope>(isRecurring ? 'occurrence' : 'series')
  const [dateTouched, setDateTouched] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [acknowledgedOverlaps, setAcknowledgedOverlaps] = useState<string | null>(null)
  const [review, setReview] = useState<{ revision: number; keep: Set<Id> } | null>(null)
  const [serverErrors, setServerErrors] = useState<{ fieldId: string; message: string }[]>([])
  const [saving, setSaving] = useState(false)

  const shared: SharedValues = type === 'fixed' ? eventDraft : taskDraft
  const setShared = (patch: Partial<SharedValues>) => {
    setEventDraft((d) => ({ ...d, ...patch }))
    setTaskDraft((d) => ({ ...d, ...patch }))
  }
  const sharedText = type === 'fixed' ? eventDraft : taskDraft
  const setSharedText = (patch: { location?: string; description?: string }) => {
    setEventDraft((d) => ({ ...d, ...patch }))
    setTaskDraft((d) => ({ ...d, ...patch }))
  }

  // ---- Fixed event: the draft actually saved
  function finalEventDraft(): EventDraft {
    const withTags = { ...eventDraft, tags: splitTags(tagsText) }
    if (!(isRecurring && scope === 'series' && seriesDraft && !dateTouched)) return withTags
    const length = daysBetween(withTags.date, withTags.endDate)
    return { ...withTags, date: seriesDraft.date, endDate: addDaysToLocalDate(seriesDraft.date, length) }
  }
  const finalTaskDraft = (): TaskDraft => ({ ...taskDraft, tags: splitTags(tagsText) })

  // ---- Validation and warnings
  const eventErrors = type === 'fixed' && attempt > 0 ? validateEventDraft(finalEventDraft(), snapshot, zone) : {}
  const taskErrors = type === 'flexible' && attempt > 0 ? validateTaskDraft(finalTaskDraft(), snapshot, now, editingTask ? 'edit' : 'create', zone) : {}
  const windowErrors = Object.fromEntries(Object.entries(taskErrors).filter(([k]) => k.startsWith('preferredWindows.')).map(([k, v]) => [k.slice('preferredWindows.'.length), v]))
  const summary =
    type === 'fixed'
      ? EVENT_FIELD_ORDER.flatMap((f) => (eventErrors[f] ? [{ fieldId: fieldId(f), message: eventErrors[f] }] : []))
      : [
          ...TASK_FIELD_ORDER.flatMap((f) => (taskErrors[f] ? [{ fieldId: fieldId(f), message: taskErrors[f] }] : [])),
          ...windowSummary(`${idPrefix}-task`, windowErrors),
        ]
  const allSummary = [...summary, ...serverErrors]

  const overlaps = type === 'fixed' ? findOverlaps(snapshot, finalEventDraft(), baseEvent?.id ?? null, zone) : []
  const overlapKey = overlaps.map((o) => o.id).join('|')
  const showOverlapWarning = overlaps.length > 0 && acknowledgedOverlaps !== null
  const removedExceptions = baseEvent && isRecurring && scope === 'series' ? previewSeriesUpdate(snapshot, baseEvent.id, finalEventDraft(), zone).removedExceptions : 0

  const taskBlocks = editingTask ? taskProgress(snapshot, editingTask.id).blocks : []
  const reviewTotal = totalTaskMinutes(taskDraft)
  const reviewDeadline = isValidLocalDate(taskDraft.deadlineDate) && /^\d{2}:\d{2}$/.test(taskDraft.deadlineTime) ? instantFromLocal(taskDraft.deadlineDate, taskDraft.deadlineTime, zone) : null
  const reviewBlocked = review !== null && keptMinutes(taskBlocks, review.keep) > reviewTotal

  // ---- Save
  async function saveEvent() {
    const d = finalEventDraft()
    if (Object.keys(validateEventDraft(d, snapshot, zone)).length > 0) return
    if (overlaps.length > 0 && acknowledgedOverlaps !== overlapKey) {
      setAcknowledgedOverlaps(overlapKey)
      return
    }
    const ctx = { id: newId(), now: now.toISOString(), timeZone: zone }
    const command = editingEvent && baseEvent ? updateEvent(baseEvent.id, d, scope, scope === 'occurrence' ? editingEvent.occurrence.key : null, ctx) : createEvent(d, ctx)
    setSaving(true)
    const result = await run(command)
    setSaving(false)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    const reset = removedExceptions > 0 ? ` ${String(removedExceptions)} edited ${removedExceptions === 1 ? 'occurrence was' : 'occurrences were'} reset to match the series.` : ''
    announce(editingEvent ? `Changes saved.${reset}` : `Event ${d.title.trim()} saved`)
    onClose()
  }

  async function saveTask() {
    const d = finalTaskDraft()
    if (Object.keys(validateTaskDraft(d, snapshot, now, editingTask ? 'edit' : 'create', zone)).length > 0) return
    const ctx = { id: newId(), now: now.toISOString(), timeZone: zone }
    if (editingTask && review === null) {
      // Pure dry run: does this change need the user to choose which blocks stay?
      const check = updateTask(editingTask.id, d, ctx)(snapshot)
      if (!check.ok && check.error.some((i) => i.path === 'blocks')) {
        setReview({ revision: snapshot.revision, keep: new Set(taskBlocks.map((b) => b.id)) })
        return
      }
    }
    if (reviewBlocked) return
    const command = editingTask
      ? updateTask(editingTask.id, d, review ? { ...ctx, reviewedRevision: review.revision } : ctx, review ? [...review.keep] : undefined)
      : createTask(d, ctx)
    setSaving(true)
    const result = await run(command)
    setSaving(false)
    if (!result.ok) {
      if (Array.isArray(result.error)) {
        setServerErrors(result.error.map((issue) => ({ fieldId: fieldId(issue.path === 'blocks' ? 'title' : issue.path), message: issue.message })))
        if (result.error.some((i) => i.path === 'blocks')) setReview({ revision: snapshot.revision, keep: new Set(taskBlocks.map((b) => b.id)) })
      } else {
        announce(describeFailure(result.error), 'assertive')
      }
      return
    }
    announce(editingTask ? `Saved ${d.title.trim()}` : `Task ${d.title.trim()} saved`)
    if (findAfterSave.current && onFindTimes) onFindTimes(editingTask ? editingTask.id : ctx.id)
    else onClose()
  }

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setServerErrors([])
    setAttempt((n) => n + 1)
    if (type === 'fixed') await saveEvent()
    else await saveTask()
  }

  const title = editingTask ? 'Edit task' : editingEvent ? 'Edit event' : 'Add event'
  const saveLabel =
    type === 'flexible' ? 'Save task' : showOverlapWarning && acknowledgedOverlaps === overlapKey ? 'Save anyway' : editingEvent ? 'Save changes' : 'Save event'

  if (snapshot.calendars.length === 0) {
    return (
      <Dialog open title={title} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p>You need a calendar before adding events or tasks. Add one under “My calendars” in the sidebar.</p>
          <Button onClick={onClose}>Close</Button>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog open title={title} onClose={onClose} initialFocusRef={titleRef}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorSummary errors={allSummary} attempt={attempt} />

        {target.mode === 'create' && (
          <SegmentedControl<ItemType>
            legend="Type"
            options={TYPE_OPTIONS}
            value={type}
            onChange={(t) => {
              setType(t)
              setAttempt(0)
            }}
          />
        )}

        {isRecurring && editingEvent && (
          <fieldset className="rounded-lg border border-line p-3">
            <legend className="px-1 font-medium">Apply changes to</legend>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name={`${idPrefix}-scope`} checked={scope === 'occurrence'} onChange={() => { setScope('occurrence') }} className="size-6 accent-accent" />
              Only this event ({formatShortDate(editingEvent.occurrence.startDate)})
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name={`${idPrefix}-scope`} checked={scope === 'series'} onChange={() => { setScope('series') }} className="size-6 accent-accent" />
              All events in the series
            </label>
            {removedExceptions > 0 && (
              <p className="text-sm text-ink-muted">
                {removedExceptions} separately edited {removedExceptions === 1 ? 'occurrence' : 'occurrences'} will be reset to match the series.
              </p>
            )}
          </fieldset>
        )}

        <SharedFields
          snapshot={snapshot}
          values={shared}
          errors={type === 'fixed' ? eventErrors : taskErrors}
          fieldId={fieldId}
          titleRef={titleRef}
          onChange={setShared}
          categoryTouched={categoryTouched}
          onCategoryTouched={() => { setCategoryTouched(true) }}
        />

        {type === 'fixed' ? (
          <>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={eventDraft.allDay} onChange={(e) => { setEventDraft((d) => ({ ...d, allDay: e.target.checked })) }} className="size-6 accent-accent" />
              All day
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={eventDraft.allDay ? 'First day' : 'Date'} id={fieldId('date')} error={eventErrors.date}>
                {(p) => (
                  <input
                    {...p}
                    type="date"
                    value={eventDraft.date}
                    onChange={(e) => {
                      setDateTouched(true)
                      const date = e.target.value
                      setEventDraft((d) => (d.allDay ? { ...d, date } : { ...d, date, endDate: date }))
                    }}
                    className={inputClass}
                  />
                )}
              </Field>
              {eventDraft.allDay && (
                <Field label="Last day" id={fieldId('endDate')} error={eventErrors.endDate}>
                  {(p) => <input {...p} type="date" value={eventDraft.endDate} onChange={(e) => { setEventDraft((d) => ({ ...d, endDate: e.target.value })) }} className={inputClass} />}
                </Field>
              )}
            </div>
            {!eventDraft.allDay && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Start time" id={fieldId('startTime')} error={eventErrors.startTime}>
                    {(p) => <input {...p} type="time" value={eventDraft.startTime} onChange={(e) => { setEventDraft((d) => ({ ...d, startTime: e.target.value })) }} className={inputClass} />}
                  </Field>
                  <Field label="End time" id={fieldId('endTime')} error={eventErrors.endTime}>
                    {(p) => <input {...p} type="time" value={eventDraft.endTime} onChange={(e) => { setEventDraft((d) => ({ ...d, endTime: e.target.value })) }} className={inputClass} />}
                  </Field>
                </div>
                <label className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" checked={eventDraft.endsNextDay} onChange={(e) => { setEventDraft((d) => ({ ...d, endsNextDay: e.target.checked })) }} className="size-6 accent-accent" />
                  Ends the next day
                </label>
              </>
            )}
            {scope === 'series' && (
              <RepeatFields
                idPrefix={idPrefix}
                repeat={eventDraft.repeat}
                firstDate={eventDraft.date}
                errors={{ weekdays: eventErrors['repeat.weekdays'], interval: eventErrors['repeat.interval'], count: eventErrors['repeat.count'], date: eventErrors['repeat.date'] }}
                onChange={(repeat) => { setEventDraft((d) => ({ ...d, repeat })) }}
              />
            )}
          </>
        ) : (
          <TaskFields draft={taskDraft} errors={taskErrors} fieldId={fieldId} onChange={(patch) => { setTaskDraft((d) => ({ ...d, ...patch })) }} />
        )}

        <details className="rounded-lg border border-line p-3">
          <summary className="min-h-11 cursor-pointer content-center font-medium">More details</summary>
          <div className="mt-3 flex flex-col gap-4">
            {type === 'flexible' && (
              <TaskMoreFields
                draft={taskDraft}
                errors={taskErrors}
                fieldId={fieldId}
                onChange={(patch) => { setTaskDraft((d) => ({ ...d, ...patch })) }}
                windowsEditor={
                  <WindowsEditor
                    idPrefix={`${idPrefix}-task`}
                    windows={taskDraft.preferredWindows}
                    errors={windowErrors}
                    onChange={(preferredWindows) => { setTaskDraft((d) => ({ ...d, preferredWindows })) }}
                  />
                }
              />
            )}
            <Field label="Location">
              {(p) => <input {...p} type="text" value={sharedText.location} onChange={(e) => { setSharedText({ location: e.target.value }) }} className={inputClass} />}
            </Field>
            <Field label="Description">
              {(p) => <textarea {...p} rows={3} value={sharedText.description} onChange={(e) => { setSharedText({ description: e.target.value }) }} className={`${inputClass} py-2`} />}
            </Field>
            <Field label="Tags" hint="Separate tags with commas">
              {(p) => <input {...p} type="text" value={tagsText} onChange={(e) => { setTagsText(e.target.value) }} className={inputClass} />}
            </Field>
            {type === 'fixed' && (
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={eventDraft.busy} onChange={(e) => { setEventDraft((d) => ({ ...d, busy: e.target.checked })) }} className="size-6 accent-accent" />
                Show as busy (ClearCal won’t suggest task times during this event)
              </label>
            )}
          </div>
        </details>

        {review && editingTask && (
          <ChooseBlocksStep
            blocks={taskBlocks}
            keep={review.keep}
            totalMinutes={reviewTotal}
            deadline={reviewDeadline}
            timeZone={zone}
            onToggle={(blockId, kept) => {
              setReview((r) => {
                if (!r) return r
                const keep = new Set(r.keep)
                if (kept) keep.add(blockId)
                else keep.delete(blockId)
                return { ...r, keep }
              })
            }}
          />
        )}

        {showOverlapWarning && (
          <div role="alert" className="rounded-lg border-2 border-line-control bg-muted-surface p-3">
            <p className="font-medium">This event overlaps other events:</p>
            <ul className="list-disc pl-5">
              {overlaps.map((o) => (
                <li key={o.id}>
                  Overlaps {o.title} ({o.kind === 'event' ? formatShortDate(o.occurrence.startDate) : 'task block'}, {formatTimeRange(o.start, o.end, zone)})
                </li>
              ))}
            </ul>
            <p className="mt-1 text-sm">Choose “Save anyway” to keep both, or change the time.</p>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <Button onClick={onClose}>Cancel</Button>
          {type === 'flexible' && onFindTimes && (
            <Button type="submit" disabled={saving || reviewBlocked} onClick={() => { findAfterSave.current = true }}>
              Save and find times
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={saving || reviewBlocked} onClick={() => { findAfterSave.current = false }}>
            {saveLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
