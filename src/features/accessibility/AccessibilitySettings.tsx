import { ChevronDown, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ColorScheme, Density } from '../../core/model/types'
import { setColorScheme, setDensity, setHighContrast, setReduceMotion } from '../../core/services/preferences'
import { SegmentedControl } from '../../shared/ui/SegmentedControl'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { AddCategoryForm } from './AddCategoryForm'
import { PaletteEditor } from './PaletteEditor'

const DENSITY_OPTIONS = [
  { value: 'minimal', label: 'Minimal' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'detailed', label: 'Detailed' },
] as const satisfies readonly { value: Density; label: string }[]

const SCHEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match my device' },
] as const satisfies readonly { value: ColorScheme; label: string }[]

/** Display preferences never replace the Undo target or touch scheduling data (ADR-065). */
const DISPLAY_ONLY = { undoable: false } as const

/** Accessibility settings (SPEC §5.2): density, high contrast and colors, first on the Settings page (A11Y-014). */
export function AccessibilitySettings() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const [colorsOpen, setColorsOpen] = useState(false)
  const colorsSummary = useRef<HTMLElement>(null)

  async function changeDensity(density: Density) {
    const result = await run(setDensity(density), DISPLAY_ONLY)
    const label = DENSITY_OPTIONS.find((o) => o.value === density)?.label ?? density
    if (result.ok) announce(`Information density set to ${label}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  async function changeScheme(scheme: ColorScheme) {
    const result = await run(setColorScheme(scheme), DISPLAY_ONLY)
    const label = SCHEME_OPTIONS.find((o) => o.value === scheme)?.label ?? scheme
    if (result.ok) announce(`Appearance set to ${label}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  async function changeReduceMotion(on: boolean) {
    const result = await run(setReduceMotion(on), DISPLAY_ONLY)
    if (result.ok) announce(on ? 'Reduce motion on' : 'Reduce motion off')
    else announce(describeFailure(result.error), 'assertive')
  }

  async function changeHighContrast(on: boolean) {
    const result = await run(setHighContrast(on), DISPLAY_ONLY)
    if (result.ok) announce(on ? 'High contrast on' : 'High contrast off')
    else announce(describeFailure(result.error), 'assertive')
  }

  return (
    // The page's h1 already says "Accessibility", so the section has no heading of its own.
    <section id="accessibility" aria-label="Accessibility settings" className="flex flex-col gap-6 rounded-xl border border-line bg-card p-5">
      <SegmentedControl<Density>
        legend="Information density"
        hint="Changes how much each card shows. Nothing is deleted."
        options={DENSITY_OPTIONS}
        value={snapshot.preferences.density}
        onChange={(d) => void changeDensity(d)}
      />
      <SegmentedControl<ColorScheme>
        legend="Appearance"
        hint="Light or dark colors. Match my device follows your system setting. High contrast works with each of them."
        options={SCHEME_OPTIONS}
        value={snapshot.preferences.colorScheme ?? 'light'}
        onChange={(s) => void changeScheme(s)}
      />
      <div>
        <label className="flex min-h-11 items-center gap-3 font-medium">
          <input
            type="checkbox"
            role="switch"
            checked={snapshot.preferences.highContrast}
            onChange={(e) => void changeHighContrast(e.target.checked)}
            aria-describedby="high-contrast-hint"
            className="size-6 shrink-0 accent-accent"
          />
          High contrast
        </label>
        <p id="high-contrast-hint" className="pl-9 text-sm text-ink-muted">Maximum text contrast, strong borders and a thicker focus outline, in light or dark.</p>
      </div>
      <div>
        <label className="flex min-h-11 items-center gap-3 font-medium">
          <input
            type="checkbox"
            role="switch"
            checked={snapshot.preferences.reduceMotion ?? false}
            onChange={(e) => void changeReduceMotion(e.target.checked)}
            aria-describedby="reduce-motion-hint"
            className="size-6 shrink-0 accent-accent"
          />
          Reduce motion
        </label>
        <p id="reduce-motion-hint" className="pl-9 text-sm text-ink-muted">
          Replaces sliding and zooming with a quick fade. Also on when your device asks for reduced motion.
        </p>
      </div>
      {/* Collapsed by default so the rest of Settings stays a short Tab away (A11Y-006 progressive disclosure). */}
      <details open={colorsOpen} onToggle={(e) => { setColorsOpen(e.currentTarget.open) }} className="group rounded-lg border border-line-control">
        <summary ref={colorsSummary} className="flex min-h-11 cursor-pointer list-none items-center gap-1 px-3 font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden="true" size={18} data-chevron="collapsed" className="shrink-0 group-open:hidden" />
          <ChevronDown aria-hidden="true" size={18} data-chevron="expanded" className="hidden shrink-0 group-open:block" />
          Colors and categories
        </summary>
        <div className="flex flex-col gap-6 p-3">
          {/* After a successful save the section closes and focus returns to its trigger; failures keep it open. */}
          <PaletteEditor onSaved={() => { setColorsOpen(false); colorsSummary.current?.focus() }} />
          <AddCategoryForm />
        </div>
      </details>
    </section>
  )
}
