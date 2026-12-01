import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { AgendaItem } from '../../core/agenda/agenda'
import { deleteEvent, type EditScope } from '../../core/services/events'
import { useAppSnapshot, useCommands, useToday } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { focusFallback } from '../../shared/a11y/focus'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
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
  const [deleting, setDeleting] = useState<AgendaItem | null>(null)

  const remove = useCallback(
    async (item: AgendaItem, scope: EditScope) => {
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
          void undo().then((r) => {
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
        setTarget({ mode: 'create', date: opts?.date ?? today })
      },
      openEdit: (item) => {
        setTarget({ mode: 'edit', item })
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
          key={target.mode === 'edit' ? target.item.id : `new-${target.date}`}
          target={target}
          onClose={() => {
            setTarget(null)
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
