import { PageHeading } from './PageHeading'

/** Honest placeholder for a view scheduled in a later phase (tracked in docs/requirements-tracker.md). */
export function UpcomingView({ title, phase, description }: { title: string; phase: number; description: string }) {
  return (
    <>
      <PageHeading title={title} />
      <p className="max-w-prose text-ink-muted">
        This view is being built (Phase {phase}). {description}
      </p>
    </>
  )
}
