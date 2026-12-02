import type { WeekStart } from '../../core/model/types'
import { setWeekStartsOn } from '../../core/services/preferences'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SegmentedControl } from '../../shared/ui/SegmentedControl'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { AccessibilitySettings } from '../accessibility'
import { ResetWorkspace } from '../workspace'
import { SchedulingWindowsSection } from './components/SchedulingWindowsSection'

const WEEK_START_OPTIONS = [
  { value: '0', label: 'Sunday' },
  { value: '1', label: 'Monday' },
] as const

/** Settings: accessibility first (A11Y-014), then calendar, scheduling hours and workspace reset. */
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
        <AccessibilitySettings />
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
        <SchedulingWindowsSection />
        <ResetWorkspace />
      </div>
    </>
  )
}
