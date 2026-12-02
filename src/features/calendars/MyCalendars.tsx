import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { newId } from '../../core/model/ids'
import type { Id } from '../../core/model/types'
import {
  calendarItemCount,
  createCalendar,
  deleteCalendar,
  renameCalendar,
  setAllCalendarsVisible,
  setCalendarCategory,
  setCalendarVisible,
  type DeleteCalendarMode,
} from '../../core/services/calendars'
import type { SnapshotCommand } from '../../core/services/command'
import { setCalendarsExpanded } from '../../core/services/preferences'
import { ok } from '../../core/services/result'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { selectCalendarsExpanded, selectCategoryById } from '../../state/selectors'
import { focusFallback } from '../../shared/a11y/focus'
import { Tooltip } from '../../shared/ui/Tooltip'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
import { CalendarBulkControls } from './CalendarBulkControls'
import { CalendarFormDialog, type CalendarFormValues } from './CalendarFormDialog'
import { CalendarRow } from './CalendarRow'
import { DeleteCalendarDialog } from './DeleteCalendarDialog'

type Mode = { kind: 'add' } | { kind: 'edit'; id: Id } | { kind: 'delete'; id: Id } | null

/** Display-only: saved, but never the Undo target (FR-022). */
const DISPLAY_ONLY = { undoable: false }

/** Run commands in sequence as one change, stopping at the first failure. */
function both(first: SnapshotCommand, second: SnapshotCommand): SnapshotCommand {
  return (s) => {
    const a = first(s)
    return a.ok ? second(a.value) : a
  }
}

/**
 * Calendar visibility and management (FR-004). Hiding is display-only and never touches calendar contents; hidden
 * calendars still block scheduling. The section can be collapsed, and that choice persists (FR-019).
 */
export function MyCalendars() {
  const snapshot = useAppSnapshot()
  const { run, undo } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()
  const contentId = useId()
  const [mode, setMode] = useState<Mode>(null)
  const checkboxes = useRef(new Map<Id, HTMLInputElement>())
  const addButton = useRef<HTMLButtonElement>(null)
  const selectAllButton = useRef<HTMLButtonElement>(null)
  const deselectAllButton = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<'select' | 'deselect' | null>(null)

  const expanded = selectCalendarsExpanded(snapshot)
  const visibleIds = new Set(snapshot.preferences.visibleCalendarIds)
  const total = snapshot.calendars.length
  const visibleCount = snapshot.calendars.filter((c) => visibleIds.has(c.id)).length
  const close = () => {
    setMode(null)
  }

  // A bulk button that just did its job is now disabled and cannot keep focus, so focus moves to its partner.
  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    pendingFocus.current = null
    ;(target === 'select' ? selectAllButton : deselectAllButton).current?.focus()
  }, [visibleCount])

  async function toggleSection() {
    const result = await run(setCalendarsExpanded(!expanded), DISPLAY_ONLY)
    if (!result.ok) announce(describeFailure(result.error), 'assertive')
  }

  async function toggle(id: Id, name: string, show: boolean) {
    const result = await run(setCalendarVisible(id, show), DISPLAY_ONLY)
    if (result.ok) announce(`${name} calendar ${show ? 'shown' : 'hidden'}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  async function setAll(show: boolean) {
    pendingFocus.current = show ? 'deselect' : 'select'
    const result = await run(setAllCalendarsVisible(show), DISPLAY_ONLY)
    if (result.ok) announce(show ? 'All calendars shown' : 'All calendars hidden')
    else {
      pendingFocus.current = null
      announce(describeFailure(result.error), 'assertive')
    }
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
    // Where focus should land once this row is gone: the calendar that takes its place, else the one before it.
    const index = snapshot.calendars.findIndex((c) => c.id === id)
    const neighbor = snapshot.calendars[index + 1] ?? snapshot.calendars[index - 1]
    close()
    const result = await run(deleteCalendar(id, deleteMode))
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    window.setTimeout(() => {
      const target = (neighbor && checkboxes.current.get(neighbor.id)) ?? addButton.current
      if (target?.isConnected) target.focus()
      else focusFallback()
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
  const Chevron = expanded ? ChevronDown : ChevronRight

  return (
    <section aria-labelledby="my-calendars-heading" className="mt-4 border-t border-line pt-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 id="my-calendars-heading" className="min-w-0 text-sm font-semibold text-ink-muted">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={expanded ? contentId : undefined}
            onClick={() => void toggleSection()}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-left hover:bg-muted-surface"
          >
            <Chevron aria-hidden="true" size={18} className="shrink-0" />
            My calendars
          </button>
        </h2>
        <Tooltip text="Add calendar">
          <button
            ref={addButton}
            type="button"
            aria-label="Add calendar"
            onClick={() => {
              setMode({ kind: 'add' })
            }}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-accent hover:bg-muted-surface"
          >
            <Plus aria-hidden="true" size={20} />
          </button>
        </Tooltip>
      </div>

      {expanded &&
        (total === 0 ? (
          <p id={contentId} className="px-3 text-sm text-ink-muted">
            No calendars yet.
          </p>
        ) : (
          <div id={contentId}>
            <CalendarBulkControls
              allVisible={visibleCount === total}
              noneVisible={visibleCount === 0}
              onSelectAll={() => void setAll(true)}
              onDeselectAll={() => void setAll(false)}
              selectAllRef={selectAllButton}
              deselectAllRef={deselectAllButton}
            />
            <ul className="flex flex-col">
              {snapshot.calendars.map((calendar) => (
                <CalendarRow
                  key={calendar.id}
                  calendar={calendar}
                  category={selectCategoryById(snapshot, calendar.categoryId)}
                  visible={visibleIds.has(calendar.id)}
                  onToggle={(show) => void toggle(calendar.id, calendar.name, show)}
                  onEdit={() => {
                    setMode({ kind: 'edit', id: calendar.id })
                  }}
                  onDelete={() => {
                    setMode({ kind: 'delete', id: calendar.id })
                  }}
                  registerCheckbox={(id, element) => {
                    if (element) checkboxes.current.set(id, element)
                    else checkboxes.current.delete(id)
                  }}
                />
              ))}
            </ul>
            <p className="mt-2 px-3 text-sm text-ink-muted">
              {visibleCount} of {total} {total === 1 ? 'calendar' : 'calendars'} visible
            </p>
          </div>
        ))}

      {mode?.kind === 'add' && (
        <CalendarFormDialog
          title="Add calendar"
          submitLabel="Add calendar"
          initial={{ name: '', categoryId: 'cat-other' }}
          onClose={close}
          onSubmit={(v: CalendarFormValues) => save(createCalendar(v.name, v.categoryId, newId()), `Calendar ${v.name.trim()} added`)}
        />
      )}
      {mode?.kind === 'edit' && managed && (
        <CalendarFormDialog
          title={`Edit ${managed.name}`}
          submitLabel="Save changes"
          initial={{ name: managed.name, categoryId: managed.categoryId }}
          onClose={close}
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
