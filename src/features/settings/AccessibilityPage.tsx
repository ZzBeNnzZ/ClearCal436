import { Link } from 'react-router'
import { PageHeading } from '../../shared/ui/PageHeading'
import { AccessibilitySettings } from '../accessibility'

/** Accessibility (SPEC §5.2): density, appearance, high contrast, reduced motion, palette and categories. Reached from the header. */
export function AccessibilityPage() {
  return (
    <>
      <PageHeading title="Accessibility">Density, colors, contrast, motion and your own category palette.</PageHeading>
      <div className="flex flex-col gap-8">
        <AccessibilitySettings />
        <p>
          Week start, scheduling hours and workspace data are in{' '}
          <Link to="/settings" className="inline-flex min-h-6 items-center text-accent underline">
            Settings
          </Link>
          .
        </p>
      </div>
    </>
  )
}
