import { Accessibility } from 'lucide-react'
import { Link } from 'react-router'
import type { WeekStart } from '../../core/model/types'
import { setWeekStartsOn } from '../../core/services/preferences'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SegmentedControl } from '../../shared/ui/SegmentedControl'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { ResetWorkspace } from '../workspace'
import { SchedulingWindowsSection } from './components/SchedulingWindowsSection'

const WEEK_START_OPTIONS = [
  { value: '0', label: 'Sunday' },
  { value: '1', label: 'Monday' },
] as const

/** General settings: week start, scheduling hours and workspace reset. Appearance lives on the Accessibility page. */
export function SettingsPage() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()

  async function changeWeekStart(value: '0' | '1') {
    const weekStartsOn: WeekStart = value === '1' ? 1 : 0
    const result = await run(setWeekStartsOn(weekStartsOn))
    if (result.ok) announce(`Weeks now start on ${weekStartsOn === 1 ? 'Monday' : 'Sunday'}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  return (
    <>
      <PageHeading title="Settings" />
      <div className="flex flex-col gap-8">
        <section aria-labelledby="calendar-settings-heading" className="rounded-xl border border-line bg-card p-5">
          <h2 id="calendar-settings-heading" className="mb-4 text-xl font-semibold">
            Calendar
          </h2>
          <SegmentedControl<'0' | '1'>
            legend="Week starts on"
            options={WEEK_START_OPTIONS}
            value={snapshot.preferences.weekStartsOn === 1 ? '1' : '0'}
            onChange={(v) => void changeWeekStart(v)}
          />
        </section>
        <section aria-labelledby="accessibility-link-heading" className="rounded-xl border border-line bg-card p-5">
          <h2 id="accessibility-link-heading" className="mb-2 text-xl font-semibold">
            Accessibility
          </h2>
          <p className="mb-3">Density, appearance, high contrast, reduced motion, colors and categories have their own page.</p>
          <Link to="/accessibility" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-control px-4 font-medium text-ink hover:bg-muted-surface">
            <Accessibility aria-hidden="true" size={20} />
            Open Accessibility
          </Link>
        </section>
        <SchedulingWindowsSection />
        <ResetWorkspace />
      </div>
    </>
  )
}
