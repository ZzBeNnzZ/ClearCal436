import { Plus, Trash2 } from 'lucide-react'
import type { TimeWindow } from '../../../core/model/types'
import { WEEKDAY_NAMES, WEEKDAY_SHORT } from '../../../core/time/format'
import { addWindowButtonId, windowFieldId } from './windowIds'

const inputClass = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3 disabled:opacity-60'

/**
 * Edits a list of scheduling windows (FR-010): a days fieldset, start and end times and "Until midnight" (24:00).
 * Errors are keyed like validateWindows(): "0.daysOfWeek", "0.endTime".
 */
export function WindowsEditor({
  idPrefix,
  windows,
  errors,
  onChange,
}: {
  idPrefix: string
  windows: TimeWindow[]
  errors: Record<string, string>
  onChange: (windows: TimeWindow[]) => void
}) {
  const set = (index: number, patch: Partial<TimeWindow>) => {
    onChange(windows.map((w, i) => (i === index ? { ...w, ...patch } : w)))
  }
  const errorText = (index: number, field: string) => errors[`${String(index)}.${field}`]

  return (
    <div className="flex flex-col gap-4">
      {windows.map((w, index) => {
        const n = index + 1
        const untilMidnight = w.endTime === '24:00'
        const startError = errorText(index, 'startTime')
        const endError = errorText(index, 'endTime')
        const daysError = errorText(index, 'daysOfWeek')
        return (
          <fieldset key={index} className="rounded-lg border border-line p-3">
            <legend className="px-1 font-medium">Time window {n}</legend>
            <fieldset aria-describedby={daysError ? `${windowFieldId(idPrefix, index, 'daysOfWeek')}-error` : undefined}>
              <legend className="mb-1 text-sm font-medium">Days</legend>
              <div className="flex flex-wrap gap-x-3">
                {WEEKDAY_NAMES.map((name, day) => (
                  <label key={name} className="flex min-h-11 items-center gap-2">
                    <input
                      id={day === 0 ? windowFieldId(idPrefix, index, 'daysOfWeek') : undefined}
                      type="checkbox"
                      checked={w.daysOfWeek.includes(day)}
                      aria-invalid={daysError ? true : undefined}
                      onChange={(e) => {
                        const days = e.target.checked ? [...w.daysOfWeek, day] : w.daysOfWeek.filter((d) => d !== day)
                        set(index, { daysOfWeek: days.sort((a, b) => a - b) })
                      }}
                      className="size-6 accent-accent"
                    />
                    <span aria-hidden="true">{WEEKDAY_SHORT[day]}</span>
                    <span className="sr-only">{name}</span>
                  </label>
                ))}
              </div>
              {daysError && (
                <p id={`${windowFieldId(idPrefix, index, 'daysOfWeek')}-error`} className="text-sm text-danger">
                  <span className="sr-only">Error:</span> {daysError}
                </p>
              )}
            </fieldset>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor={windowFieldId(idPrefix, index, 'startTime')} className="font-medium">
                  Start Time
                </label>
                <input
                  id={windowFieldId(idPrefix, index, 'startTime')}
                  type="time"
                  value={w.startTime}
                  aria-invalid={startError ? true : undefined}
                  onChange={(e) => { set(index, { startTime: e.target.value }) }}
                  className={inputClass}
                />
                {startError && <p className="text-sm text-danger"><span className="sr-only">Error:</span> {startError}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={windowFieldId(idPrefix, index, 'endTime')} className="font-medium">
                  End Time
                </label>
                <input
                  id={windowFieldId(idPrefix, index, 'endTime')}
                  type="time"
                  value={untilMidnight ? '' : w.endTime}
                  disabled={untilMidnight}
                  aria-invalid={endError ? true : undefined}
                  onChange={(e) => { set(index, { endTime: e.target.value }) }}
                  className={inputClass}
                />
                {endError && <p className="text-sm text-danger"><span className="sr-only">Error:</span> {endError}</p>}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={untilMidnight}
                  onChange={(e) => { set(index, { endTime: e.target.checked ? '24:00' : '23:00' }) }}
                  className="size-6 accent-accent"
                />
                Until Midnight
              </label>
              {windows.length > 1 && (
                <button
                  type="button"
                  onClick={() => { onChange(windows.filter((_, i) => i !== index)) }}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-danger hover:bg-muted-surface"
                >
                  <Trash2 aria-hidden="true" size={16} />
                  Remove Window {n}
                </button>
              )}
            </div>
          </fieldset>
        )
      })}
      <button
        id={addWindowButtonId(idPrefix)}
        type="button"
        onClick={() => { onChange([...windows, { daysOfWeek: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '17:00' }]) }}
        className="inline-flex min-h-11 items-center gap-1 self-start rounded-lg px-2 font-medium text-accent hover:bg-muted-surface"
      >
        <Plus aria-hidden="true" size={16} />
        Add Another Time Window
      </button>
      {errors.windows && <p className="text-sm text-danger"><span className="sr-only">Error:</span> {errors.windows}</p>}
    </div>
  )
}
