import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react'
import { PALETTES, paletteById } from '../../core/palette/presets'
import { setCategoryColors } from '../../core/services/palette'
import { Button } from '../../shared/ui/Button'
import { ErrorSummary } from '../../shared/ui/ErrorSummary'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { ColorRow } from './ColorRow'
import { checkDraft, draftFrom, draftFromHex, matchingPreset, type PaletteDraft } from './paletteDraft'

/**
 * Palette presets and per-category HEX/RGB colors (FR-017, A11Y-004, A11Y-015). Edits are a draft: nothing is
 * saved until "Save colors", Cancel restores the saved colors, and leaving with unsaved edits says so.
 */
export function PaletteEditor() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()
  const id = useId()
  const categories = snapshot.categories
  const [draft, setDraft] = useState<PaletteDraft>(() => draftFrom(categories))
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)

  // Categories added after the editor opened join the draft with their saved color.
  const rows = categories.map((c) => ({ category: c, draft: draft[c.id] ?? draftFromHex(c.color), fieldId: `${id}-${c.id}` }))
  const checked = rows.map((r) => ({ ...r, check: checkDraft(r.draft) }))
  const dirty = checked.some((r) => r.check.hex !== r.category.color)
  const preset = matchingPreset(Object.fromEntries(rows.map((r) => [r.category.id, r.draft])))
  const errors = attempt > 0 ? checked.flatMap((r) => (r.check.error ? [{ fieldId: r.fieldId, message: `${r.category.name}: ${r.check.error}` }] : [])) : []

  const dirtyRef = useRef(false)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  useEffect(() => () => {
    if (dirtyRef.current) toast({ message: 'Palette changes discarded' })
  }, [toast])

  const update = (categoryId: string, next: PaletteDraft[string]) => { setDraft((d) => ({ ...d, [categoryId]: next })) }

  function choosePreset(presetId: string) {
    const palette = paletteById(presetId)
    if (!palette) return
    setDraft((d) => ({ ...d, ...Object.fromEntries(Object.entries(palette.colors).map(([cat, hex]) => [cat, draftFromHex(hex)])) }))
  }

  async function save(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (checked.some((r) => r.check.error)) {
      setAttempt((n) => n + 1)
      return
    }
    const changes = Object.fromEntries(checked.filter((r) => r.check.hex !== r.category.color).map((r) => [r.category.id, r.check.hex ?? '']))
    if (Object.keys(changes).length === 0) {
      announce('No changes to save')
      return
    }
    setSaving(true)
    const result = await run(setCategoryColors(changes, preset))
    setSaving(false)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    setAttempt(0)
    setDraft(draftFrom(result.value.categories))
    announce('Palette saved')
  }

  function cancel() {
    setDraft(draftFrom(categories))
    setAttempt(0)
    announce('Palette changes canceled')
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-4">
      <h3 id={`${id}-heading`} className="text-lg font-semibold">Color palette</h3>
      <p className="text-ink-muted">Every category always shows its icon and name too, so color is never the only clue.</p>
      <form noValidate onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
        <ErrorSummary errors={errors} attempt={attempt} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Preset</legend>
          {[...PALETTES, ...(preset === 'custom' ? [{ id: 'custom', name: 'Custom', description: 'Your own colors.' }] : [])].map((p) => (
            <div key={p.id} className="rounded-lg border border-line-control p-3">
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <input
                  type="radio"
                  name={`${id}-preset`}
                  value={p.id}
                  checked={preset === p.id}
                  onChange={() => { choosePreset(p.id) }}
                  aria-describedby={`${id}-preset-${p.id}`}
                  className="size-6 shrink-0 accent-accent"
                />
                {p.name}
              </label>
              <p id={`${id}-preset-${p.id}`} className="pl-9 text-sm text-ink-muted">{p.description}</p>
            </div>
          ))}
        </fieldset>
        <div className="flex flex-col gap-3">
          {rows.map((r) => <ColorRow key={r.category.id} category={r.category} draft={r.draft} fieldId={r.fieldId} onChange={(next) => { update(r.category.id, next) }} />)}
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <Button onClick={() => { choosePreset('default') }}>Reset palette</Button>
          <Button onClick={cancel}>Cancel color changes</Button>
          <Button type="submit" variant="primary" disabled={saving}>Save colors</Button>
        </div>
      </form>
    </section>
  )
}
