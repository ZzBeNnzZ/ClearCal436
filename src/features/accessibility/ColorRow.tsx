import { deriveAccentTokens } from '../../core/palette/accent'
import { parseUserColor } from '../../core/palette/validateColor'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { cardColorStyle, categoryMark } from '../event-card'
import { Field } from '../../shared/ui/Field'
import { checkDraft, draftFromHex, type ColorDraft } from './paletteDraft'

const input = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'
const CHANNELS = [['r', 'red'], ['g', 'green'], ['b', 'blue']] as const

/**
 * One color (a category or the app accent): a native color picker swatch plus typed HEX and red/green/blue inputs, all
 * kept in sync (A11Y-015: the typed inputs always remain, so the picker is never the only way). Every change is a draft;
 * the sample chip previews it and the contrast result is text, never color alone.
 */
export function ColorRow({ name, icon, savedColor, kind = 'category', draft, fieldId, onChange }: {
  name: string
  icon?: string
  /** Shown while the typed color is not valid yet. */
  savedColor: string
  /** "accent" is the app-wide button and link color; it is checked for buttons and links, not category cards. */
  kind?: 'category' | 'accent'
  draft: ColorDraft
  fieldId: string
  onChange: (next: ColorDraft) => void
}) {
  const { hex, error, status } = checkDraft(draft, kind)
  const preview = hex ?? savedColor
  const accentTokens = deriveAccentTokens(preview)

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

  function pick(value: string) {
    const parsed = parseUserColor(value)
    if (parsed) onChange(draftFromHex(parsed))
  }
  const channelError = (v: string) => (/^\d{1,3}$/.test(v) && Number(v) <= 255 ? undefined : 'Enter a number from 0 to 255')

  return (
    <fieldset className="rounded-lg border border-line p-3">
      <legend className="flex items-center gap-2 px-1 font-semibold">
        {icon && <CategoryIcon name={icon} size={18} style={{ color: categoryMark(preview) }} />}
        {name}
      </legend>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="color"
          aria-label={`${name} color picker`}
          value={preview.toLowerCase()}
          onChange={(e) => { pick(e.target.value) }}
          className="size-11 shrink-0 cursor-pointer rounded-lg border border-line-control bg-card p-1"
        />
        {/* The same solid card styling as real event cards (and their high contrast override), fixed and flexible. */}
        {kind === 'category' && (
          <>
            <span aria-hidden="true" data-preview="fixed" className="event-card rounded-xl border border-line px-2 py-1 text-sm font-medium" style={{ ...cardColorStyle(preview), borderInlineStartColor: 'var(--card-ink)', borderInlineStartWidth: 4, borderInlineStartStyle: 'solid' }}>
              <span className="inline-flex items-center gap-1">{icon && <CategoryIcon name={icon} size={14} style={{ color: 'var(--card-icon)' }} />}{name} event</span>
            </span>
            <span aria-hidden="true" data-preview="flexible" className="event-card event-card--flexible rounded-xl px-2 py-1 text-sm font-medium" style={{ ...cardColorStyle(preview), borderInlineStartColor: 'var(--card-ink)', borderInlineStartWidth: 4, borderInlineStartStyle: 'solid' }}>
              <span>{name} flexible task</span>
            </span>
          </>
        )}
        {kind === 'accent' && (
          <span aria-hidden="true" data-preview="accent" className="rounded-lg px-3 py-1 text-sm font-medium" style={{ background: accentTokens.accent, color: accentTokens.onAccent }}>
            Button sample
          </span>
        )}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,10rem)_repeat(3,minmax(0,6rem))]">
        <Field label={`${name} color, HEX`} id={fieldId} error={error ?? undefined} {...(status && { hint: status })}>
          {(p) => <input {...p} type="text" inputMode="text" autoComplete="off" spellCheck={false} value={draft.hex} onChange={(e) => { setHex(e.target.value) }} className={input} />}
        </Field>
        {CHANNELS.map(([key, word]) => (
          <Field key={key} label={`${name} ${word} value, 0 to 255`} error={channelError(draft[key])}>
            {(p) => <input {...p} type="number" min={0} max={255} step={1} value={draft[key]} onChange={(e) => { setChannel(key, e.target.value) }} className={input} />}
          </Field>
        ))}
      </div>
    </fieldset>
  )
}
