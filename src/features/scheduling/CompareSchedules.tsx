import type { AppSnapshot } from '../../core/model/types'
import type { ProposalResult } from '../../core/scheduling/types'
import { Button } from '../../shared/ui/Button'
import { describeCandidate, excludedNotes, outcomeNotice } from './model'
import { StepHeading } from './StepHeading'

/** The validated options side by side as a list. Partial schedules, overdue work and proven versus unproven outcomes are stated in words. */
export function CompareSchedules({ proposal, snapshot, onPreview, onBack, onClose }: { proposal: ProposalResult; snapshot: AppSnapshot; onPreview: (index: number) => void; onBack: () => void; onClose: () => void }) {
  const notice = outcomeNotice(proposal, snapshot)
  const notes = excludedNotes(proposal, snapshot)
  const count = proposal.candidates.length
  return (
    <div className="flex flex-col gap-4">
      <StepHeading>{count === 0 ? 'No schedule to show' : count === 1 ? 'One schedule option' : `Choose from ${String(count)} schedule options`}</StepHeading>
      {notice && (
        <div className="rounded-lg border-2 border-line-control bg-muted-surface p-3">
          <p className="font-medium">{notice.text}</p>
          {notice.reasons.length > 0 && (
            <ul className="mt-2 list-disc pl-5">
              {notice.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {proposal.generation.analysis.status !== 'infeasible-proven' && count === 0 && <p className="mt-2">Try widening your scheduling hours in Settings, allowing tasks to be split, or moving a deadline.</p>}
        </div>
      )}
      {notes.length > 0 && (
        <ul className="list-disc pl-5">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {count > 0 && (
        <ol className="grid gap-3">
          {proposal.candidates.map((c, i) => {
            const view = describeCandidate(c, snapshot)
            const id = `schedule-option-${String(i + 1)}`
            return (
              <li key={c.candidate.id} aria-labelledby={id} className="rounded-xl border border-line bg-card p-4">
                <h4 id={id} className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                  Option {i + 1}: {view.label}
                  {view.partial && <span className="rounded-md border border-line-control bg-muted-surface px-2 text-sm font-medium">Partial schedule</span>}
                </h4>
                <p className="mt-1">{view.benefit}</p>
                <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                  {view.facts.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                {view.unscheduled.length > 0 && (
                  <p className="mt-2 text-sm font-medium">
                    Not scheduled: {view.unscheduled.map((u) => `${u.title} (${u.minutes} min)`).join(', ')}
                  </p>
                )}
                <div className="mt-3">
                  <Button variant="primary" onClick={() => { onPreview(i) }}>
                    Preview option {i + 1}
                  </Button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button onClick={onBack}>Back</Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </div>
  )
}
