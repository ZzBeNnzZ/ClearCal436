import { useState } from 'react'
import type { Id } from '../../core/model/types'
import { BlockDialog } from './BlockDialog'
import { PlanPreviewDialog } from './PlanPreviewDialog'

export interface FindTimesDialogProps {
  taskId: Id
  /** Reschedule this block instead of planning the task's remaining time. */
  blockId?: Id
  onClose: () => void
  onEditTask?: () => void
}

/** Suggestions first, with a keyboard-only manual fallback in the same flow (FR-011, FR-013, A11Y-010). */
export function FindTimesDialog({ taskId, blockId, onClose, onEditTask }: FindTimesDialogProps) {
  const [manual, setManual] = useState(false)
  if (manual) return <BlockDialog taskId={taskId} {...(blockId && { blockId })} onClose={onClose} />
  return (
    <PlanPreviewDialog
      taskId={taskId}
      {...(blockId && { blockId })}
      onClose={onClose}
      onScheduleManually={() => { setManual(true) }}
      {...(onEditTask && { onEditTask })}
    />
  )
}
