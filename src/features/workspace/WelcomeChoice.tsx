import { CalendarDays, CalendarPlus, Sparkles, type LucideIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { WorkspaceSeed } from '../../state/context'
import { useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { PageHeading } from '../../shared/ui/PageHeading'
import { useAnnounce } from '../../shared/ui/useAnnounce'

const CHOICES: readonly { seed: WorkspaceSeed; title: string; description: string; icon: LucideIcon }[] = [
  { seed: 'empty', title: 'Start with an empty calendar', description: 'Add your own calendars, events and tasks.', icon: CalendarPlus },
  {
    seed: 'demo',
    title: 'Load the sample week',
    description: 'A fictional student week (Nov 30 – Dec 6, 2026) with classes, a job and four tasks.',
    icon: CalendarDays,
  },
  {
    seed: 'example',
    title: 'Explore with example data',
    description: 'A busy, realistic calendar around this week for trying every feature. Not used in the study.',
    icon: Sparkles,
  },
]

/** First launch: explicit blank or sample start (SPEC §8.1, FR-023). */
export function WelcomeChoice() {
  const { startWorkspace } = useCommands()
  const announce = useAnnounce()
  const [busy, setBusy] = useState(false)
  const id = useId()

  async function start(seed: WorkspaceSeed) {
    setBusy(true)
    const result = await startWorkspace(seed)
    setBusy(false)
    if (result.ok) announce(seed === 'demo' ? 'Sample week loaded' : seed === 'example' ? 'Example data loaded' : 'Empty calendar ready')
    else announce(describeFailure(result.error), 'assertive')
  }

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-12 sm:py-20">
      <PageHeading title="Welcome to ClearCal">Plan fixed events and flexible tasks in one calm view. How would you like to start?</PageHeading>
      <ul className="grid gap-4 sm:grid-cols-3">
        {CHOICES.map(({ seed, title, description, icon: Icon }) => (
          <li key={seed} className="flex flex-col gap-3 rounded-xl border border-line bg-card p-5">
            <Icon aria-hidden="true" className="text-accent" />
            {/* The button's name is exactly its visible text (WCAG 2.5.3); the description is linked, not part of the name. */}
            <button
              type="button"
              disabled={busy}
              onClick={() => void start(seed)}
              aria-describedby={`${id}-${seed}`}
              className="min-h-11 rounded-lg border border-line-control px-4 py-2 text-left text-lg font-semibold hover:border-accent hover:bg-accent-soft"
            >
              {title}
            </button>
            <p id={`${id}-${seed}`} className="text-ink-muted">
              {description}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-ink-muted">Your calendar stays in this browser. Nothing is sent to a server.</p>
    </main>
  )
}
