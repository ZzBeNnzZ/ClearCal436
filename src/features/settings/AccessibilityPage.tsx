import { Link } from 'react-router'
import { PageHeading } from '../../shared/ui/PageHeading'
import { AppearanceSection } from './components/AppearanceSection'

/** Accessibility: appearance presets, high contrast and the custom palette (FR-017, FR-018). Reached from the header. */
export function AccessibilityPage() {
  return (
    <>
      <PageHeading title="Accessibility">Colors, contrast and your own category palette.</PageHeading>
      <div className="flex flex-col gap-8">
        <AppearanceSection />
        <p>
          Week start, scheduling hours and workspace data are in{' '}
          <Link to="/settings" className="text-accent underline">
            Settings
          </Link>
          .
        </p>
      </div>
    </>
  )
}
