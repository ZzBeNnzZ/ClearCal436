import { useCallback, useState, type DragEvent } from 'react'
import type { AgendaItem } from '../../core/agenda/agenda'
import type { AppSnapshot, LocalDate } from '../../core/model/types'
import { canDrag, dropSlots, planMove, type DropSlot } from '../../core/services/dragMove'
import { formatTimeRange } from '../../core/time/format'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useUndoableCommand } from '../tasks'

/**
 * Drag-and-drop moves for list views (Today, Week, Agenda). One hook owns the drag state; views spread its props onto
 * cards (sources), drop targets and their container. Every drop goes through `planMove`, so it reuses the editors'
 * commands and rules and has Undo. Dragging is a pointer enhancement only: the editors stay the keyboard path (A11Y-010).
 */
export interface DragMove {
  dragging: AgendaItem | null
  hovered: string | null
  refusal: string | null
  /** Drop targets on `date`, keyed by the start of the free-time row they belong to. Empty while not dragging. */
  slotsFor: (date: LocalDate) => Map<string, DropSlot[]>
  sourceProps: (item: AgendaItem) => { draggable: boolean; onDragStart?: (e: DragEvent) => void; onDragEnd: () => void; 'data-dragging'?: true }
  targetProps: (slot: DropSlot) => { onDragOver: (e: DragEvent) => void; onDragLeave: () => void; onDrop: (e: DragEvent) => void }
  containerProps: { onDragOver: (e: DragEvent) => void; onDrop: (e: DragEvent) => void }
  zone: string
}

export function useDragMove(snapshot: AppSnapshot, now: Date): DragMove {
  const zone = snapshot.preferences.timeZone
  const announce = useAnnounce()
  const runUndoable = useUndoableCommand()
  const [dragging, setDragging] = useState<AgendaItem | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)

  const endDrag = useCallback(() => {
    setDragging(null)
    setHovered(null)
  }, [])
  const refuse = useCallback(
    (reason: string) => {
      const text = `Can't move here: ${reason}.`
      setRefusal(text)
      announce(text, 'assertive')
    },
    [announce],
  )
  const slotsFor = (date: LocalDate) =>
    dragging ? new Map(dropSlots(snapshot, date, dragging, now).map((g) => [g.gapStart, g.slots])) : new Map<string, DropSlot[]>()
  async function dropAt(start: string) {
    const item = dragging
    endDrag()
    if (!item) return
    const planned = planMove(snapshot, item, start, now)
    if (!planned.ok) {
      refuse(planned.error)
      return
    }
    setRefusal(null)
    await runUndoable(planned.value.command, `Moved ${item.title} to ${formatTimeRange(planned.value.start, planned.value.end, zone)}`)
  }
  return {
    dragging,
    hovered,
    refusal,
    zone,
    slotsFor,
    sourceProps: (item) => {
      const draggable = canDrag(item)
      return {
        draggable,
        ...(draggable && {
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', item.id)
            setDragging(item)
            setRefusal(null)
            announce(`Moving ${item.title}. Free times show where it can go.`)
          },
        }),
        onDragEnd: endDrag,
        ...(dragging?.id === item.id && { 'data-dragging': true as const }),
      }
    },
    targetProps: (slot) => ({
      onDragOver: (e) => {
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        setHovered(slot.start)
      },
      onDragLeave: () => {
        setHovered((h) => (h === slot.start ? null : h))
      },
      onDrop: (e) => {
        e.preventDefault()
        e.stopPropagation()
        void dropAt(slot.start)
      },
    }),
    /** A drop anywhere that is not a target is refused with a reason, never ignored. */
    containerProps: {
      onDragOver: (e) => {
        if (dragging) e.preventDefault()
      },
      onDrop: (e) => {
        if (!dragging) return
        e.preventDefault()
        endDrag()
        refuse('drop it on one of the highlighted free times')
      },
    },
  }
}
