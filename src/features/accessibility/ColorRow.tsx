import type { Category } from '../../core/model/types'
import { parseUserColor } from '../../core/palette/validateColor'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { Field } from '../../shared/ui/Field'
import { checkDraft, draftFromHex, type ColorDraft } from './paletteDraft'

const input = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'
const CHANNELS = [['r', 'red'], ['g', 'green'], ['b', 'blue']] as const

/**
 * One category's color as text inputs: HEX plus red/green/blue numbers (A11Y-015, no pointer-only picker).
 * The swatch and sample chip preview the draft; the contrast result is text, never color alone.
 */
export function ColorRow({ category, draft, fieldId, onChange }: {
  category: Category
  draft: ColorDraft
  fieldId: string
  onChange: (next: ColorDraft) => void
}) {
  const { hex, error, status } = checkDraft(draft)
  const preview = hex ?? category.color

  function setChannel(channel: 'r' | 'g' | 'b', value: string) {
    const next = { ...draft, [channel]: value }
    const parsed = parseUserColor({ r: Number(next.r), g: Number(next.g), b: Number(next.b) })
    const filled = next.r !== '' && next.g !== '' && next.b !== ''
    onChange(parsed && filled ? { ...next, hex: parsed } : next)
  }

  function setHex(value: string) {
    const parsed = parseUserColor(value)
    onChange(parsed ? { ...draftFromHex(parsed), hex: value } : { ...draft, hex: value })
  }

  const channelError = (v: string) => (/^\d{1,3}$/.test(v) && Number(v) <= 255 ? undefined : 'Enter a number from 0 to 255')

  return (
    <fieldset className="rounded-lg border border-line p-3">
      <legend className="flex items-center gap-2 px-1 font-semibold">
        <CategoryIcon name={category.icon} size={18} style={{ color: preview }} />
        {category.name}
      </legend>
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden="true" className="size-8 shrink-0 rounded-lg border border-line-control" style={{ background: preview }} />
        <span aria-hidden="true" className="rounded-lg border border-line px-2 py-1 text-sm" style={{ borderInlineStart: `4px solid ${preview}`, background: `color-mix(in srgb, ${preview} 12%, white)` }}>
          {category.name} sample
        </span>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,10rem)_repeat(3,minmax(0,6rem))]">
        <Field label={`${category.name} color, HEX`} id={fieldId} error={error ?? undefined} {...(status && { hint: status })}>
          {(p) => <input {...p} type="text" inputMode="text" autoComplete="off" spellCheck={false} value={draft.hex} onChange={(e) => { setHex(e.target.value) }} className={input} />}
        </Field>
        {CHANNELS.map(([key, word]) => (
          <Field key={key} label={`${category.name} ${word} value, 0 to 255`} error={channelError(draft[key])}>
            {(p) => <input {...p} type="number" min={0} max={255} step={1} value={draft[key]} onChange={(e) => { setChannel(key, e.target.value) }} className={input} />}
          </Field>
        ))}
      </div>
    </fieldset>
  )
}
