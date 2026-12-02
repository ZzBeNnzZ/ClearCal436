import { Check } from 'lucide-react'
import { appearanceOf, APPEARANCE_LABEL, COLORBLIND_COLORS, customBase, effectiveColor, LIGHT_COLORS, DARK_COLORS } from '../../../core/appearance/palettes'
import type { Appearance, Scheme } from '../../../core/model/types'
import { setAppearance, setHighContrast } from '../../../core/services/appearance'
import { useAnnounce } from '../../../shared/ui/useAnnounce'
import { useAppSnapshot, useCommands } from '../../../state/hooks'
import { describeFailure } from '../../../state/messages'
import { CustomPaletteEditor } from './CustomPaletteEditor'
import { ThemePreview } from './ThemePreview'

const OPTIONS: { value: Appearance; scheme: Scheme; help: string }[] = [
  { value: 'light', scheme: 'light', help: 'The default light look and category colors.' },
  { value: 'dark', scheme: 'dark', help: 'Dark surfaces with lighter category colors.' },
  { value: 'colorblind', scheme: 'light', help: 'Category colors chosen to stay distinct with common color vision deficiencies. Icons always show the category too.' },
  { value: 'custom', scheme: 'light', help: 'Choose your own category colors on a light or dark base.' },
]

/** Appearance, the custom palette and the independent high contrast switch (FR-017, FR-018). All display-only. */
export function AppearanceSection() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const prefs = snapshot.preferences
  const current = appearanceOf(prefs)

  async function choose(value: Appearance) {
    const result = await run(setAppearance(value), { undoable: false })
    announce(result.ok ? `${APPEARANCE_LABEL[value]} appearance on` : describeFailure(result.error), result.ok ? 'polite' : 'assertive')
  }
  async function toggleContrast(on: boolean) {
    const result = await run(setHighContrast(on), { undoable: false })
    announce(result.ok ? `High contrast ${on ? 'on' : 'off'}` : describeFailure(result.error), result.ok ? 'polite' : 'assertive')
  }
  const previewColors = (value: Appearance): Record<string, string> => {
    if (value === 'dark') return DARK_COLORS
    if (value === 'colorblind') return COLORBLIND_COLORS
    if (value === 'custom') return Object.fromEntries(snapshot.categories.map((c) => [c.id, effectiveColor({ appearance: 'custom', ...(prefs.customPalette ? { customPalette: prefs.customPalette } : {}) }, c)]))
    return LIGHT_COLORS
  }
  return (
    <section aria-labelledby="appearance-heading" className="rounded-xl border border-line bg-card p-5">
      <h2 id="appearance-heading" className="mb-4 text-xl font-semibold">
        Appearance
      </h2>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-medium">Color theme</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {OPTIONS.map((o) => {
            const scheme = o.value === 'custom' ? customBase(prefs) : o.scheme
            const label = APPEARANCE_LABEL[o.value]
            const id = `appearance-${o.value}`
            return (
              <label key={o.value} htmlFor={id} className="flex cursor-pointer flex-col gap-2 rounded-xl border-2 border-line-control bg-card p-3 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus">
                <span className="flex items-center gap-2 font-semibold">
                  <input id={id} type="radio" name="appearance" value={o.value} checked={current === o.value} onChange={() => void choose(o.value)} aria-labelledby={`${id}-name`} aria-describedby={`${id}-help`} className="size-6 accent-accent" />
                  <span id={`${id}-name`}>{label}</span>
                  {current === o.value && (
                    <span className="ml-auto inline-flex items-center gap-1 text-sm font-medium">
                      <Check size={16} aria-hidden="true" />Selected
                    </span>
                  )}
                </span>
                <ThemePreview scheme={scheme} colors={previewColors(o.value)} categories={snapshot.categories} />
                <span id={`${id}-help`} className="text-sm text-ink-muted">
                  {o.help}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <div className="mt-5">
        <label className="flex min-h-11 items-center gap-2 font-medium">
          <input type="checkbox" checked={prefs.highContrast} onChange={(e) => void toggleContrast(e.target.checked)} aria-describedby="contrast-help" className="size-6 accent-accent" />
          High contrast
        </label>
        <p id="contrast-help" className="ml-8 text-sm text-ink-muted">
          Stronger text, borders and focus outlines. Works with every appearance above.
        </p>
      </div>
      {current === 'custom' && <CustomPaletteEditor />}
    </section>
  )
}
