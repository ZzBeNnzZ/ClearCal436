import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { EventAgendaItem } from '../../core/agenda/agenda'
import { deleteEvent, type EditScope } from '../../core/services/events'
import { useAppSnapshot, useCommands, useToday } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { focusFallback } from '../../shared/a11y/focus'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
import type { Id } from '../../core/model/types'
import { FindTimesDialog } from '../scheduling'
import { DeleteEventDialog } from './DeleteEventDialog'
import { EventEditorContext, type EventEditorApi } from './editorContext'
import { EventEditorDialog, type EditorTarget } from './EventEditorDialog'

/** Owns the single add/edit/delete event flow so any view can open it (SPEC §2.1 "Add Event"). */
export function EventEditorProvider({ children }: { children: ReactNode }) {
  const today = useToday()
  const snapshot = useAppSnapshot()
  const { run, undo } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()
  const [target, setTarget] = useState<EditorTarget | null>(null)
  const [deleting, setDeleting] = useState<EventAgendaItem | null>(null)
  const [finding, setFinding] = useState<Id | null>(null)

  const remove = useCallback(
    async (item: EventAgendaItem, scope: EditScope) => {
      setDeleting(null)
      const result = await run(deleteEvent(item.occurrence.eventId, scope, scope === 'occurrence' ? item.occurrence.key : null))
      if (!result.ok) {
        announce(describeFailure(result.error), 'assertive')
        return
      }
      // The deleted card had focus; land on the page heading instead of <body>.
      window.setTimeout(() => {
        if (document.activeElement === document.body || !document.activeElement?.isConnected) focusFallback()
      }, 0)
      toast({
        message: `Deleted ${item.title}`,
        actionLabel: 'Undo',
        onAction: () => {
          // Revision-aware: an older toast must not undo a newer, unrelated change.
          void undo(result.value.revision).then((r) => {
            announce(r.ok ? `Restored ${item.title}` : describeFailure(r.error), r.ok ? 'polite' : 'assertive')
          })
        },
      })
    },
    [run, undo, announce, toast],
  )

  const api = useMemo<EventEditorApi>(
    () => ({
      openCreate: (opts) => {
        setTarget({ mode: 'create', date: opts?.date ?? today, type: opts?.type ?? 'fixed' })
      },
      openEdit: (item) => {
        setTarget(item.kind === 'event' ? { mode: 'edit-event', item } : { mode: 'edit-task', taskId: item.taskId })
      },
      openEditTask: (taskId) => {
        setTarget({ mode: 'edit-task', taskId })
      },
      openDelete: (item) => {
        const recurring = snapshot.fixedEvents.find((e) => e.id === item.occurrence.eventId)?.recurrence !== undefined
        if (recurring) setDeleting(item)
        else void remove(item, 'series')
      },
    }),
    [today, snapshot, remove],
  )

  return (
    <EventEditorContext.Provider value={api}>
      {children}
      {target && (
        <EventEditorDialog
          key={target.mode === 'edit-event' ? target.item.id : target.mode === 'edit-task' ? `task-${target.taskId}` : `new-${target.date}-${target.type}`}
          target={target}
          onClose={() => {
            setTarget(null)
          }}
          onFindTimes={(taskId) => {
            setTarget(null)
            setFinding(taskId)
          }}
        />
      )}
      {finding && (
        <FindTimesDialog
          key={finding}
          taskId={finding}
          onClose={() => {
            setFinding(null)
          }}
          onEditTask={() => {
            setFinding(null)
            setTarget({ mode: 'edit-task', taskId: finding })
          }}
        />
      )}
      {deleting && (
        <DeleteEventDialog
          item={deleting}
          onCancel={() => {
            setDeleting(null)
          }}
          onConfirm={(scope) => void remove(deleting, scope)}
        />
      )}
    </EventEditorContext.Provider>
  )
}
