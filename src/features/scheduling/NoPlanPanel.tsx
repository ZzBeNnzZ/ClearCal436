import { useId } from 'react'
import type { Diagnosis, DiagnosisAction } from '../../core/scheduling/suggest'
import { Button } from '../../shared/ui/Button'

interface NoPlanPanelProps {
  diagnosis: Diagnosis
  onAllowSplit: () => void
  onWidenHours: () => void
  onEditTask?: (() => void) | undefined
  onScheduleManually: () => void
}

/** Plain-language reason nothing fits, with the next steps that could help (SPEC §4.4). */
export function NoPlanPanel({ diagnosis, onAllowSplit, onWidenHours, onEditTask, onScheduleManually }: NoPlanPanelProps) {
  const headingId = useId()
  const actions: Record<DiagnosisAction, { label: string; onClick: () => void } | null> = {
    'allow-split': { label: 'Allow splitting', onClick: onAllowSplit },
    'widen-hours': { label: 'Try times outside your usual hours', onClick: onWidenHours },
    'change-deadline': onEditTask ? { label: 'Change deadline', onClick: onEditTask } : null,
    'shorten-duration': onEditTask ? { label: 'Change duration', onClick: onEditTask } : null,
    'schedule-manually': { label: 'Schedule manually', onClick: onScheduleManually },
  }
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="font-semibold">No suggestions yet</h3>
      <p>{diagnosis.message}</p>
      <div className="flex flex-wrap gap-2">
        {diagnosis.suggestions.map((key) => {
          const action = actions[key]
          return action && <Button key={key} onClick={action.onClick}>{action.label}</Button>
        })}
      </div>
    </section>
  )
}
