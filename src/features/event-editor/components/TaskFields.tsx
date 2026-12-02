import type { TaskDraft } from '../../../core/services/tasks'
import { Field } from '../../../shared/ui/Field'
import { inputClass } from './SharedFields'

const numberValue = (n: number) => (Number.isNaN(n) ? '' : n)

/** Flexible-task-only fields (FR-007, SPEC §2.4): duration, deadline and splitting. */
export function TaskFields({
  draft,
  errors,
  fieldId,
  onChange,
}: {
  draft: TaskDraft
  errors: Record<string, string>
  fieldId: (field: string) => string
  onChange: (patch: Partial<TaskDraft>) => void
}) {
  return (
    <>
      <fieldset>
        <legend className="mb-1 font-medium">How long will it take?</legend>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Hours" id={fieldId('durationHours')} error={errors.durationHours}>
            {(p) => <input {...p} type="number" min={0} max={168} value={numberValue(draft.durationHours)} onChange={(e) => { onChange({ durationHours: e.target.valueAsNumber }) }} className={inputClass} />}
          </Field>
          <Field label="Minutes" id={fieldId('durationMinutes')} error={errors.durationMinutes}>
            {(p) => <input {...p} type="number" min={0} max={59} step={5} value={numberValue(draft.durationMinutes)} onChange={(e) => { onChange({ durationMinutes: e.target.valueAsNumber }) }} className={inputClass} />}
          </Field>
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Deadline date" id={fieldId('deadlineDate')} error={errors.deadlineDate}>
          {(p) => <input {...p} type="date" value={draft.deadlineDate} onChange={(e) => { onChange({ deadlineDate: e.target.value }) }} className={inputClass} />}
        </Field>
        <Field label="Deadline time" id={fieldId('deadlineTime')} error={errors.deadlineTime}>
          {(p) => <input {...p} type="time" value={draft.deadlineTime} onChange={(e) => { onChange({ deadlineTime: e.target.value }) }} className={inputClass} />}
        </Field>
      </div>
      <div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={draft.allowSplit} aria-describedby={fieldId('allowSplit-hint')} onChange={(e) => { onChange({ allowSplit: e.target.checked }) }} className="size-6 accent-accent" />
          Allow splitting into smaller blocks
        </label>
        <p id={fieldId('allowSplit-hint')} className="text-sm text-ink-muted">
          ClearCal considers one block as well as several. Without this, the task always stays one block.
        </p>
      </div>
    </>
  )
}

/** Flexible-task fields inside "More details": earliest start and task-specific hours. */
export function TaskMoreFields({
  draft,
  errors,
  fieldId,
  onChange,
  windowsEditor,
}: {
  draft: TaskDraft
  errors: Record<string, string>
  fieldId: (field: string) => string
  onChange: (patch: Partial<TaskDraft>) => void
  windowsEditor: React.ReactNode
}) {
  return (
    <>
      <fieldset>
        <legend className="mb-1 font-medium">Earliest start (optional)</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Earliest start date" id={fieldId('earliestDate')} error={errors.earliestDate}>
            {(p) => <input {...p} type="date" value={draft.earliestDate} onChange={(e) => { onChange({ earliestDate: e.target.value }) }} className={inputClass} />}
          </Field>
          <Field label="Earliest start time" id={fieldId('earliestTime')} error={errors.earliestTime}>
            {(p) => <input {...p} type="time" value={draft.earliestTime} onChange={(e) => { onChange({ earliestTime: e.target.value }) }} className={inputClass} />}
          </Field>
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={draft.usePreferredWindows} onChange={(e) => { onChange({ usePreferredWindows: e.target.checked }) }} className="size-6 accent-accent" />
        Use different hours for this task
      </label>
      {draft.usePreferredWindows && windowsEditor}
    </>
  )
}
