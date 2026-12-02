import { DensitySection } from './DensitySection'

/**
 * The sections of the View options panel, shared by the desktop rail and the narrow-screen dialog.
 * Later display preferences (legend, filters, ...) are added here as further sections.
 */
export function ViewOptionsContent() {
  return (
    <div className="flex flex-col gap-6">
      <DensitySection />
    </div>
  )
}
