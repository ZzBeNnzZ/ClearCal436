import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { normalizeColor, parseColor, readableTextColor } from '../../../core/appearance/color'
import { checkCustomColor, customBase, presetColor } from '../../../core/appearance/palettes'
import type { Category, CustomPalette, Id, Scheme } from '../../../core/model/types'
import { saveCustomPalette } from '../../../core/services/appearance'
import { Button } from '../../../shared/ui/Button'
import { CategoryIcon } from '../../../shared/ui/CategoryIcon'
import { SegmentedControl } from '../../../shared/ui/SegmentedControl'
import { useAnnounce } from '../../../shared/ui/useAnnounce'
import { useToast } from '../../../shared/ui/useToast'
import { useAppSnapshot, useCommands } from '../../../state/hooks'
import { describeFailure } from '../../../state/messages'
import { ThemePreview } from './ThemePreview'

const inputClass = 'min-h-11 rounded-lg border border-line-control bg-card px-3'
const BASES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const

/** What the user typed for one category, kept until it is valid (or the row is reset). */
interface Typed {
  hex?: string
  rgb?: [string, string, string]
  error: string | null
}

/**
 * One category. Collapsed: icon, name, swatch and HEX. Expanded: native picker, typed HEX, typed RGB and Reset
 * (typed inputs are always offered, A11Y-015). Changes only update the editor's draft.
 */
function ColorRow({
  category,
  base,
  shown,
  custom,
  typed,
  onColor,
  onTyped,
  onReset,
}: {
  category: Category
  base: Scheme
  shown: string
  custom: boolean
  typed: Typed | undefined
  onColor: (hex: string) => void
  onTyped: (typed: Typed) => void
  onReset: () => void
}) {
  const id = useId()
  const channels = parseColor(shown) ?? { r: 0, g: 0, b: 0 }
  const error = typed?.error ?? null
  const errorId = `${id}-error`

  function accept(input: string, keep: Omit<Typed, 'error'>) {
    const checked = checkCustomColor(input, base)
    if (checked.ok) onColor(checked.hex)
    else onTyped({ ...keep, error: checked.message })
  }
  function typeRgb(index: 0 | 1 | 2, text: string) {
    const parts: [string, string, string] = [...(typed?.rgb ?? [String(channels.r), String(channels.g), String(channels.b)])]
    parts[index] = text
    if (parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) {
      onTyped({ rgb: parts, error: 'Enter whole numbers from 0 to 255 for red, green and blue.' })
      return
    }
    accept(`rgb(${parts.join(', ')})`, { rgb: parts })
  }
  const rgb = typed?.rgb ?? [String(channels.r), String(channels.g), String(channels.b)]
  const hex = normalizeColor(shown) ?? shown
  return (
    <li className="rounded-lg border border-line">
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg px-3 py-2 [&::-webkit-details-marker]:hidden">
          <CategoryIcon name={category.icon} size={18} style={{ color: shown }} />
          <span className="font-medium">{category.name}</span>
          <span aria-hidden="true" className="inline-block size-5 rounded-full border border-line-control" style={{ background: shown }} />
          <span className="font-mono text-sm">{hex}</span>
          {custom && <span className="text-sm text-ink-muted">(custom)</span>}
          {error && <span className="text-sm font-medium text-danger">Needs a fix</span>}
          <ChevronDown aria-hidden="true" size={18} className="ml-auto transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-line p-3">
          <div className="flex flex-wrap items-center gap-3">
            <input type="color" aria-label={`${category.name} color picker`} value={hex.toLowerCase()} onChange={(e) => { accept(e.target.value, {}) }} className="size-11 cursor-pointer rounded-lg border border-line-control bg-card p-1" />
            <label className="flex items-center gap-2">
              <span>{category.name} HEX</span>
              <input type="text" value={typed?.hex ?? hex} onChange={(e) => { accept(e.target.value, { hex: e.target.value }) }} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} spellCheck={false} autoComplete="off" className={`${inputClass} w-28 font-mono`} />
            </label>
            {(['Red', 'Green', 'Blue'] as const).map((name, i) => (
              <label key={name} className="flex items-center gap-1">
                <span>{category.name} {name}</span>
                <input type="number" min={0} max={255} inputMode="numeric" value={rgb[i]} onChange={(e) => { typeRgb(i as 0 | 1 | 2, e.target.value) }} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} className={`${inputClass} w-20`} />
              </label>
            ))}
            <Button onClick={onReset} disabled={!custom && !typed} aria-label={`Reset ${category.name} color`}>
              Reset
            </Button>
          </div>
          <p className="mt-2 inline-block rounded px-2 py-0.5 text-sm font-medium" style={{ background: shown, color: readableTextColor(shown) }}>
            {category.name} sample text
          </p>
          {error && (
            <p id={errorId} role="alert" className="mt-2 font-medium text-danger">
              {error}
            </p>
          )}
        </div>
      </details>
    </li>
  )
}

const samePalette = (a: CustomPalette, b: CustomPalette) => a.base === b.base && JSON.stringify(Object.entries(a.colors).sort()) === JSON.stringify(Object.entries(b.colors).sort())

/**
 * Edits a draft of the custom palette. The live preview shows the draft; the app's palette changes only on Save
 * (one display-only commit, so Undo history and scheduling plans are untouched). Cancel and leaving discard the draft.
 */
export function CustomPaletteEditor() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()
  const saved: CustomPalette = { base: customBase(snapshot.preferences), colors: { ...snapshot.preferences.customPalette?.colors } }
  const [draft, setDraft] = useState<CustomPalette>(saved)
  const [typed, setTyped] = useState<Record<Id, Typed>>({})
  const [saving, setSaving] = useState(false)

  const shownFor = (c: Category) => {
    const own = draft.colors[c.id]
    const checked = own === undefined ? null : checkCustomColor(own, draft.base)
    return checked?.ok ? checked.hex : presetColor(draft.base, c)
  }
  const colors = Object.fromEntries(snapshot.categories.map((c) => [c.id, shownFor(c)]))
  const hasErrors = Object.values(typed).some((t) => t.error !== null)
  const changed = !samePalette(draft, saved)

  const setColor = (id: Id, hex: string) => {
    setDraft((d) => ({ ...d, colors: { ...d.colors, [id]: hex } }))
    setTyped(({ [id]: _cleared, ...rest }) => rest)
  }
  const resetColor = (id: Id) => {
    setDraft((d) => {
      const { [id]: _removed, ...rest } = d.colors
      return { ...d, colors: rest }
    })
    setTyped(({ [id]: _cleared, ...rest }) => rest)
  }
  const discard = () => {
    setDraft(saved)
    setTyped({})
    announce('Unsaved palette changes discarded')
  }
  async function save() {
    setSaving(true)
    const result = await run(saveCustomPalette(draft), { undoable: false })
    setSaving(false)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    setDraft({ base: draft.base, colors: { ...result.value.preferences.customPalette?.colors } })
    setTyped({})
    toast({ message: 'Custom palette saved' })
  }

  return (
    <div className="mt-6 flex flex-col gap-4 border-t border-line pt-5">
      <h3 className="text-lg font-semibold">Custom palette</h3>
      <SegmentedControl<Scheme> legend="Base appearance" options={BASES} value={draft.base} onChange={(base) => { setDraft((d) => ({ ...d, base })); setTyped({}) }} />
      <p className="text-ink-muted">
        Open a category to pick a color, type a HEX code such as #2563A9, or type red, green and blue values. Colors must stay visible against the {draft.base} background. Changes appear in the preview and are applied when you choose Save palette.
      </p>
      <ul className="grid gap-2">
        {snapshot.categories.map((c) => (
          <ColorRow
            key={c.id}
            category={c}
            base={draft.base}
            shown={shownFor(c)}
            custom={draft.colors[c.id] !== undefined}
            typed={typed[c.id]}
            onColor={(hex) => { setColor(c.id, hex) }}
            onTyped={(t) => { setTyped((all) => ({ ...all, [c.id]: t })) }}
            onReset={() => { resetColor(c.id) }}
          />
        ))}
      </ul>
      <div>
        <Button onClick={() => { setDraft((d) => ({ ...d, colors: {} })); setTyped({}) }} disabled={Object.keys(draft.colors).length === 0 && Object.keys(typed).length === 0}>
          Reset custom palette
        </Button>
      </div>
      <div>
        <h4 className="mb-2 font-medium">Live preview{changed ? ' (unsaved changes)' : ''}</h4>
        <div className="max-w-sm">
          <ThemePreview scheme={draft.base} colors={colors} categories={snapshot.categories} rows={snapshot.categories.length} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Button variant="primary" onClick={() => void save()} disabled={!changed || hasErrors || saving}>
          Save palette
        </Button>
        <Button onClick={discard} disabled={(!changed && Object.keys(typed).length === 0) || saving}>
          Cancel
        </Button>
        {hasErrors ? <p className="text-sm font-medium text-danger">Fix the highlighted colors before saving.</p> : changed ? <p className="text-sm text-ink-muted">You have unsaved changes.</p> : null}
      </div>
    </div>
  )
}
