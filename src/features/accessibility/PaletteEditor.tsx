import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react'
import { PALETTES, paletteById, type Palette } from '../../core/palette/presets'
import { applyPalette, setCategoryColors } from '../../core/services/palette'
import { Button } from '../../shared/ui/Button'
import { ErrorSummary } from '../../shared/ui/ErrorSummary'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { ColorRow } from './ColorRow'
import { checkDraft, draftFrom, draftFromHex, type PaletteDraft } from './paletteDraft'
import { categoryMark } from '../event-card'

const CUSTOM = 'custom'
/** The default app accent, the starting point for a custom accent. */
const DEFAULT_ACCENT = '#5B46C5'

/** Read-only color list of one preset: a swatch plus text, so the colors are named and never color alone (A11Y-003). */
function PresetColors({ palette, categories }: { palette: Palette; categories: readonly { id: string; name: string }[] }) {
  return (
    <ul aria-label={`${palette.name} colors`} className="mt-2 grid gap-x-4 gap-y-1 pl-9 text-sm sm:grid-cols-2">
      {categories.flatMap((c) => {
        const hex = palette.colors[c.id as keyof Palette['colors']]
        const word = palette.colorNames[c.id as keyof Palette['colorNames']]
        if (!hex) return []
        return [
          <li key={c.id} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-4 shrink-0 rounded border border-line-control" style={{ background: categoryMark(hex) }} />
            <span>{c.name}: {word} <span className="text-ink-muted">{hex}</span></span>
          </li>,
        ]
      })}
    </ul>
  )
}

/**
 * Palette presets and a custom palette (FR-017, A11Y-004, A11Y-015). Presets are read-only: each lists the color of every
 * category in text. Only "Custom" has HEX/RGB inputs. Choosing a palette is a draft until "Save colors"; saving changes
 * the whole app (buttons, surfaces, text, focus outline), not only category colors. Cancel restores the saved palette.
 */
export function PaletteEditor({ onSaved }: { onSaved?: () => void } = {}) {
  const snapshot = useAppSnapshot()
  const { run, undo } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()
  const id = useId()
  const categories = snapshot.categories
  const savedPalette = snapshot.preferences.paletteId
  const savedChoice = paletteById(savedPalette) ? savedPalette : CUSTOM
  const savedAccent = snapshot.preferences.customAccent ?? DEFAULT_ACCENT

  const [choice, setChoice] = useState<string>(savedChoice)
  const [draft, setDraft] = useState<PaletteDraft>(() => draftFrom(categories))
  const [accentDraft, setAccentDraft] = useState(() => draftFromHex(savedAccent))
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const custom = choice === CUSTOM

  // Categories added after the editor opened join the draft with their saved color.
  const rows = categories.map((c) => ({ category: c, draft: draft[c.id] ?? draftFromHex(c.color), fieldId: `${id}-${c.id}` }))
  const checked = rows.map((r) => ({ ...r, check: checkDraft(r.draft) }))
  const accentCheck = checkDraft(accentDraft, 'accent')
  const accentFieldId = `${id}-accent`
  const customDirty = checked.some((r) => r.check.hex !== r.category.color) || accentCheck.hex !== savedAccent
  const dirty = choice !== savedChoice || (custom && customDirty)
  const errors = attempt > 0 && custom
    ? [
        ...checked.flatMap((r) => (r.check.error ? [{ fieldId: r.fieldId, message: `${r.category.name}: ${r.check.error}` }] : [])),
        ...(accentCheck.error ? [{ fieldId: accentFieldId, message: `App accent: ${accentCheck.error}` }] : []),
      ]
    : []

  const dirtyRef = useRef(false)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  useEffect(() => () => {
    if (dirtyRef.current) toast({ message: 'Palette changes discarded' })
  }, [toast])

  function reset(from = snapshot) {
    setChoice(paletteById(from.preferences.paletteId) ? from.preferences.paletteId : CUSTOM)
    setDraft(draftFrom(from.categories))
    setAccentDraft(draftFromHex(from.preferences.customAccent ?? DEFAULT_ACCENT))
    setAttempt(0)
  }

  async function save(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!dirty) {
      announce('No changes to save')
      return
    }
    if (custom && (checked.some((r) => r.check.error) || accentCheck.error)) {
      setAttempt((n) => n + 1)
      return
    }
    setSaving(true)
    const result = custom
      ? await run(setCategoryColors(
          Object.fromEntries(checked.filter((r) => r.check.hex !== r.category.color).map((r) => [r.category.id, r.check.hex ?? ''])),
          CUSTOM,
          accentCheck.hex ?? DEFAULT_ACCENT,
        ))
      : await run(applyPalette(choice as Palette['id']))
    setSaving(false)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    reset(result.value)
    announce('Palette saved')
    toast({ message: 'Palette saved', actionLabel: 'Undo', onAction: () => { void undo() } })
    onSaved?.()
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-4">
      <h3 id={`${id}-heading`} className="text-lg font-semibold">Color palette</h3>
      <p className="text-ink-muted">
        A palette changes the whole app: buttons, page colors, text, focus outline, and category colors. Every category always shows its icon and name too,
        so color is never the only clue. Presets are read-only; choose Custom to set your own colors.
      </p>
      <form noValidate onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
        <ErrorSummary errors={errors} attempt={attempt} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Palette</legend>
          {PALETTES.map((p) => (
            <div key={p.id} className="rounded-lg border border-line-control p-3">
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <input
                  type="radio"
                  name={`${id}-preset`}
                  value={p.id}
                  checked={choice === p.id}
                  onChange={() => { setChoice(p.id) }}
                  aria-describedby={`${id}-preset-${p.id}`}
                  className="size-6 shrink-0 accent-accent"
                />
                {p.name}
              </label>
              <p id={`${id}-preset-${p.id}`} className="pl-9 text-sm text-ink-muted">{p.description}</p>
              <PresetColors palette={p} categories={categories} />
            </div>
          ))}
          <div className="rounded-lg border border-line-control p-3">
            <label className="flex min-h-11 items-center gap-3 font-medium">
              <input
                type="radio"
                name={`${id}-preset`}
                value={CUSTOM}
                checked={custom}
                onChange={() => { setChoice(CUSTOM) }}
                aria-describedby={`${id}-preset-${CUSTOM}`}
                className="size-6 shrink-0 accent-accent"
              />
              Custom
            </label>
            <p id={`${id}-preset-${CUSTOM}`} className="pl-9 text-sm text-ink-muted">
              Your own colors, light or dark. Pick a color or type a HEX or red, green and blue value for each category and for the app accent. Card text, icons and buttons adjust automatically so they stay readable.
            </p>
          </div>
        </fieldset>
        {custom && (
          <div className="flex flex-col gap-3">
            <ColorRow
              name="App accent"
              savedColor={savedAccent}
              kind="accent"
              draft={accentDraft}
              fieldId={accentFieldId}
              onChange={setAccentDraft}
            />
            {rows.map((r) => (
              <ColorRow
                key={r.category.id}
                name={r.category.name}
                icon={r.category.icon}
                savedColor={r.category.color}
                draft={r.draft}
                fieldId={r.fieldId}
                onChange={(next) => { setDraft((d) => ({ ...d, [r.category.id]: next })) }}
              />
            ))}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button onClick={() => { setChoice('default') }}>Reset palette</Button>
          <Button onClick={() => { reset(); announce('Palette changes canceled') }}>Cancel color changes</Button>
          <Button type="submit" variant="primary" disabled={saving}>Save colors</Button>
        </div>
      </form>
    </section>
  )
}
