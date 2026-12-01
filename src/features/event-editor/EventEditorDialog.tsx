import { useId, useState, type SyntheticEvent } from 'react'
import type { AgendaItem } from '../../core/agenda/agenda'
import { PRIORITY_LABEL } from '../../core/agenda/describe'
import { newId } from '../../core/model/ids'
import { PRIORITIES, type LocalDate, type Priority } from '../../core/model/types'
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
  type EventFieldErrors,
} from '../../core/services/events'
import { addDaysToLocalDate } from '../../core/time/dates'
import { formatShortDate, formatTimeRange } from '../../core/time/format'
import { useAppSnapshot, useCommands, useNow } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { ErrorSummary } from '../../shared/ui/ErrorSummary'
import { Field } from '../../shared/ui/Field'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { RepeatFields } from './components/RepeatFields'

export type EditorTarget = { mode: 'create'; date: LocalDate } | { mode: 'edit'; item: AgendaItem }

const inputClass = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'
const FIELD_ORDER: EventField[] = ['title', 'calendarId', 'categoryId', 'date', 'endDate', 'startTime', 'endTime', 'repeat.interval', 'repeat.weekdays', 'repeat.date', 'repeat.count']

function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)
}

/** Add or edit a fixed event (FR-006, FR-009, SPEC §2.4). Typed input is never lost on validation failure. */
export function EventEditorDialog({ target, onClose }: { target: EditorTarget; onClose: () => void }) {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const now = useNow()
  const zone = snapshot.preferences.timeZone
  const idPrefix = useId()
  const fieldId = (f: EventField) => `${idPrefix}-${f.replace('.', '-')}`

  const editing = target.mode === 'edit' ? target.item : null
  const baseEvent = editing ? snapshot.fixedEvents.find((e) => e.id === editing.occurrence.eventId) : undefined
  const isRecurring = baseEvent?.recurrence !== undefined
  const seriesDraft = baseEvent ? draftFromEvent(baseEvent, null, zone) : null

  const [draft, setDraft] = useState<EventDraft>(() => {
    if (target.mode === 'create') return emptyDraft(target.date, snapshot)
    return baseEvent ? draftFromEvent(baseEvent, isRecurring ? target.item.occurrence : null, zone) : emptyDraft(target.item.occurrence.startDate, snapshot)
  })
  const [tagsText, setTagsText] = useState(draft.tags.join(', '))
  const [scope, setScope] = useState<EditScope>(isRecurring ? 'occurrence' : 'series')
  const [categoryTouched, setCategoryTouched] = useState(target.mode === 'edit')
  const [dateTouched, setDateTouched] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [acknowledgedOverlaps, setAcknowledgedOverlaps] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const update = (patch: Partial<EventDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
  }

  /** The draft actually saved: series edits started from an occurrence keep the series' first date unless the date was changed. */
  function finalDraft(): EventDraft {
    const withTags = { ...draft, tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean) }
    if (!(isRecurring && scope === 'series' && seriesDraft && !dateTouched)) return withTags
    const length = daysBetween(withTags.date, withTags.endDate)
    return { ...withTags, date: seriesDraft.date, endDate: addDaysToLocalDate(seriesDraft.date, length) }
  }

  const errors: EventFieldErrors = attempt > 0 ? validateEventDraft(finalDraft(), snapshot, zone) : {}
  const summary = FIELD_ORDER.flatMap((f) => (errors[f] ? [{ fieldId: fieldId(f), message: errors[f] }] : []))
  const overlaps = findOverlaps(snapshot, finalDraft(), baseEvent?.id ?? null, zone)
  const overlapKey = overlaps.map((o) => o.id).join('|')
  const showOverlapWarning = overlaps.length > 0 && acknowledgedOverlaps !== null
  const removedExceptions = baseEvent && isRecurring && scope === 'series' ? previewSeriesUpdate(snapshot, baseEvent.id, finalDraft(), zone).removedExceptions : 0

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = finalDraft()
    setAttempt((n) => n + 1)
    if (Object.keys(validateEventDraft(d, snapshot, zone)).length > 0) return
    if (overlaps.length > 0 && acknowledgedOverlaps !== overlapKey) {
      setAcknowledgedOverlaps(overlapKey)
      return
    }
    setSaving(true)
    const ctx = { id: newId(), now: now.toISOString(), timeZone: zone }
    const command =
      editing && baseEvent ? updateEvent(baseEvent.id, d, scope, scope === 'occurrence' ? editing.occurrence.key : null, ctx) : createEvent(d, ctx)
    const result = await run(command)
    setSaving(false)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    const reset = removedExceptions > 0 ? ` ${String(removedExceptions)} edited ${removedExceptions === 1 ? 'occurrence was' : 'occurrences were'} reset to match the series.` : ''
    announce(editing ? `Changes saved.${reset}` : `Event ${d.title.trim()} saved`)
    onClose()
  }

  const calendars = snapshot.calendars
  const saveLabel = showOverlapWarning && acknowledgedOverlaps === overlapKey ? 'Save anyway' : editing ? 'Save changes' : 'Save event'

  return (
    <Dialog open title={editing ? 'Edit event' : 'Add event'} onClose={onClose}>
      {calendars.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p>You need a calendar before adding events. Add one under “My calendars” in the sidebar.</p>
          <Button onClick={onClose}>Close</Button>
        </div>
      ) : (
        <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
          <ErrorSummary errors={summary} attempt={attempt} />

          {isRecurring && editing && (
            <fieldset className="rounded-lg border border-line p-3">
              <legend className="px-1 font-medium">Apply changes to</legend>
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name={`${idPrefix}-scope`} checked={scope === 'occurrence'} onChange={() => { setScope('occurrence') }} className="size-5 accent-accent" />
                Only this event ({formatShortDate(editing.occurrence.startDate)})
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name={`${idPrefix}-scope`} checked={scope === 'series'} onChange={() => { setScope('series') }} className="size-5 accent-accent" />
                All events in the series
              </label>
              {removedExceptions > 0 && (
                <p className="text-sm text-ink-muted">
                  {removedExceptions} separately edited {removedExceptions === 1 ? 'occurrence' : 'occurrences'} will be reset to match the series.
                </p>
              )}
            </fieldset>
          )}

          <Field label="Title" required id={fieldId('title')} error={errors.title}>
            {(p) => <input {...p} type="text" value={draft.title} onChange={(e) => { update({ title: e.target.value }) }} className={inputClass} />}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Calendar" id={fieldId('calendarId')} error={errors.calendarId}>
              {(p) => (
                <select
                  {...p}
                  value={draft.calendarId}
                  onChange={(e) => {
                    const calendar = calendars.find((c) => c.id === e.target.value)
                    update(categoryTouched || !calendar ? { calendarId: e.target.value } : { calendarId: e.target.value, categoryId: calendar.categoryId })
                  }}
                  className={inputClass}
                >
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Category" id={fieldId('categoryId')} error={errors.categoryId}>
              {(p) => (
                <select
                  {...p}
                  value={draft.categoryId}
                  onChange={(e) => {
                    setCategoryTouched(true)
                    update({ categoryId: e.target.value })
                  }}
                  className={inputClass}
                >
                  {snapshot.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          <Field label="Priority">
            {(p) => (
              <select {...p} value={draft.priority} onChange={(e) => { update({ priority: e.target.value as Priority }) }} className={inputClass}>
                {PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY_LABEL[value]?.replace(' priority', '') ?? 'Unlisted'}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={draft.allDay} onChange={(e) => { update({ allDay: e.target.checked }) }} className="size-5 accent-accent" />
            All day
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={draft.allDay ? 'First day' : 'Date'} id={fieldId('date')} error={errors.date}>
              {(p) => (
                <input
                  {...p}
                  type="date"
                  value={draft.date}
                  onChange={(e) => {
                    setDateTouched(true)
                    update(draft.allDay ? { date: e.target.value } : { date: e.target.value, endDate: e.target.value })
                  }}
                  className={inputClass}
                />
              )}
            </Field>
            {draft.allDay && (
              <Field label="Last day" id={fieldId('endDate')} error={errors.endDate}>
                {(p) => <input {...p} type="date" value={draft.endDate} onChange={(e) => { update({ endDate: e.target.value }) }} className={inputClass} />}
              </Field>
            )}
          </div>

          {!draft.allDay && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Start time" id={fieldId('startTime')} error={errors.startTime}>
                  {(p) => <input {...p} type="time" value={draft.startTime} onChange={(e) => { update({ startTime: e.target.value }) }} className={inputClass} />}
                </Field>
                <Field label="End time" id={fieldId('endTime')} error={errors.endTime}>
                  {(p) => <input {...p} type="time" value={draft.endTime} onChange={(e) => { update({ endTime: e.target.value }) }} className={inputClass} />}
                </Field>
              </div>
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={draft.endsNextDay} onChange={(e) => { update({ endsNextDay: e.target.checked }) }} className="size-5 accent-accent" />
                Ends the next day
              </label>
            </>
          )}

          {scope === 'series' && (
            <RepeatFields
              idPrefix={idPrefix}
              repeat={draft.repeat}
              firstDate={draft.date}
              errors={{ weekdays: errors['repeat.weekdays'], interval: errors['repeat.interval'], count: errors['repeat.count'], date: errors['repeat.date'] }}
              onChange={(repeat) => {
                update({ repeat })
              }}
            />
          )}

          <details className="rounded-lg border border-line p-3">
            <summary className="min-h-11 cursor-pointer content-center font-medium">More details</summary>
            <div className="mt-3 flex flex-col gap-4">
              <Field label="Location">
                {(p) => <input {...p} type="text" value={draft.location} onChange={(e) => { update({ location: e.target.value }) }} className={inputClass} />}
              </Field>
              <Field label="Description">
                {(p) => <textarea {...p} rows={3} value={draft.description} onChange={(e) => { update({ description: e.target.value }) }} className={`${inputClass} py-2`} />}
              </Field>
              <Field label="Tags" hint="Separate tags with commas">
                {(p) => <input {...p} type="text" value={tagsText} onChange={(e) => { setTagsText(e.target.value) }} className={inputClass} />}
              </Field>
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={draft.busy} onChange={(e) => { update({ busy: e.target.checked }) }} className="size-5 accent-accent" />
                Show as busy (ClearCal won’t suggest task times during this event)
              </label>
            </div>
          </details>

          {showOverlapWarning && (
            <div role="alert" className="rounded-lg border-2 border-line-control bg-muted-surface p-3">
              <p className="font-medium">This event overlaps other events:</p>
              <ul className="list-disc pl-5">
                {overlaps.map((o) => (
                  <li key={o.id}>
                    Overlaps {o.title} ({formatShortDate(o.occurrence.startDate)}, {formatTimeRange(o.start, o.end, zone)})
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-sm">Choose “Save anyway” to keep both, or change the time.</p>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saveLabel}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
