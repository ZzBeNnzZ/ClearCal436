import { Plus, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { newId } from '../../core/model/ids'
import type { Id } from '../../core/model/types'
import { calendarItemCount, createCalendar, deleteCalendar, renameCalendar, setCalendarCategory, setCalendarVisible, type DeleteCalendarMode } from '../../core/services/calendars'
import type { SnapshotCommand } from '../../core/services/command'
import { ok } from '../../core/services/result'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { selectCategoryById } from '../../state/selectors'
import { focusFallback } from '../../shared/a11y/focus'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
import { CalendarFormDialog, type CalendarFormValues } from './CalendarFormDialog'
import { DeleteCalendarDialog } from './DeleteCalendarDialog'

type Mode = { kind: 'add' } | { kind: 'manage'; id: Id } | { kind: 'delete'; id: Id } | null

/** Run commands in sequence as one change, stopping at the first failure. */
function both(first: SnapshotCommand, second: SnapshotCommand): SnapshotCommand {
  return (s) => {
    const a = first(s)
    return a.ok ? second(a.value) : a
  }
}

/** Calendar visibility and management (FR-004). Hiding is display-only; hidden calendars still block scheduling. */
export function MyCalendars() {
  const snapshot = useAppSnapshot()
  const { run, undo } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()
  const [mode, setMode] = useState<Mode>(null)
  const visible = new Set(snapshot.preferences.visibleCalendarIds)
  const close = () => {
    setMode(null)
  }

  async function toggle(id: Id, name: string, show: boolean) {
    const result = await run(setCalendarVisible(id, show))
    if (result.ok) announce(`${name} calendar ${show ? 'shown' : 'hidden'}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  async function save(command: SnapshotCommand, success: string): Promise<string | null> {
    const result = await run(command)
    if (!result.ok) {
      if (Array.isArray(result.error)) return result.error[0]?.message ?? 'Check this field'
      announce(describeFailure(result.error), 'assertive')
      return null
    }
    announce(success)
    close()
    return null
  }

  async function remove(id: Id, name: string, deleteMode: DeleteCalendarMode) {
    close()
    const result = await run(deleteCalendar(id, deleteMode))
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    window.setTimeout(() => {
      if (document.activeElement === document.body || !document.activeElement?.isConnected) focusFallback()
    }, 0)
    toast({
      message: `Deleted ${name} calendar`,
      actionLabel: 'Undo',
      onAction: () => {
        // Revision-aware: an older toast must not undo a newer, unrelated change.
        void undo(result.value.revision).then((r) => {
          announce(r.ok ? `Restored ${name} calendar` : describeFailure(r.error), r.ok ? 'polite' : 'assertive')
        })
      },
    })
  }

  const managed = mode && mode.kind !== 'add' ? snapshot.calendars.find((c) => c.id === mode.id) : undefined

  return (
    <section aria-labelledby="my-calendars-heading" className="mt-6">
      <div className="mb-2 flex items-center justify-between px-3">
        <h2 id="my-calendars-heading" className="text-sm font-semibold text-ink-muted">
          My calendars
        </h2>
        <button
          type="button"
          onClick={() => {
            setMode({ kind: 'add' })
          }}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-accent hover:bg-muted-surface"
        >
          <Plus aria-hidden="true" size={16} />
          Add calendar
        </button>
      </div>
      {snapshot.calendars.length === 0 ? (
        <p className="px-3 text-sm text-ink-muted">No calendars yet.</p>
      ) : (
        <ul className="flex flex-col">
          {snapshot.calendars.map((calendar) => {
            const category = selectCategoryById(snapshot, calendar.categoryId)
            return (
              <li key={calendar.id} className="flex items-center">
                <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 rounded-lg px-3 hover:bg-muted-surface">
                  <input
                    type="checkbox"
                    checked={visible.has(calendar.id)}
                    onChange={(e) => void toggle(calendar.id, calendar.name, e.target.checked)}
                    className="size-6 accent-accent"
                  />
                  <CategoryIcon name={category?.icon ?? 'Calendar'} size={18} style={{ color: category?.color }} />
                  <span>{calendar.name}</span>
                  <span className="text-sm text-ink-muted">({category?.name ?? 'Other'})</span>
                </label>
                <button
                  type="button"
                  aria-label={`Manage ${calendar.name} calendar`}
                  onClick={() => {
                    setMode({ kind: 'manage', id: calendar.id })
                  }}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-muted-surface"
                >
                  <Settings2 aria-hidden="true" size={18} />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {mode?.kind === 'add' && (
        <CalendarFormDialog
          title="Add calendar"
          submitLabel="Add calendar"
          initial={{ name: '', categoryId: 'cat-other' }}
          onClose={close}
          onSubmit={(v: CalendarFormValues) => save(createCalendar(v.name, v.categoryId, newId()), `Calendar ${v.name.trim()} added`)}
        />
      )}
      {mode?.kind === 'manage' && managed && (
        <CalendarFormDialog
          title={`Manage ${managed.name}`}
          submitLabel="Save changes"
          initial={{ name: managed.name, categoryId: managed.categoryId }}
          onClose={close}
          onDelete={() => {
            setMode({ kind: 'delete', id: managed.id })
          }}
          onSubmit={(v) =>
            save(
              both(v.name.trim() === managed.name ? (s) => ok(s) : renameCalendar(managed.id, v.name), setCalendarCategory(managed.id, v.categoryId)),
              `Calendar ${v.name.trim()} saved`,
            )
          }
        />
      )}
      {mode?.kind === 'delete' && managed && (
        <DeleteCalendarDialog
          calendar={managed}
          itemCount={calendarItemCount(snapshot, managed.id)}
          others={snapshot.calendars.filter((c) => c.id !== managed.id)}
          onCancel={close}
          onConfirm={(m) => void remove(managed.id, managed.name, m)}
        />
      )}
    </section>
  )
}
