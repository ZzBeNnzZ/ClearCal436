import type { Category, Scheme } from '../../../core/model/types'
import { CategoryIcon } from '../../../shared/ui/CategoryIcon'
import { DARK_TOKENS, LIGHT_TOKENS, type ThemeTokens } from '../../../shared/styles/tokens'

const TOKENS_FOR: Record<Scheme, ThemeTokens> = { light: LIGHT_TOKENS, dark: DARK_TOKENS }

/**
 * A miniature of the app in one appearance. It draws with the theme's own token values (not the live theme), so each
 * option can show how it will look. Decorative: the option's name and description carry the meaning.
 */
export function ThemePreview({ scheme, colors, categories, rows = 3 }: { scheme: Scheme; colors: Record<string, string>; categories: Category[]; rows?: number }) {
  const t = TOKENS_FOR[scheme]
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-lg border" style={{ background: t.surfacePage, borderColor: t.borderControl, color: t.textPrimary }}>
      <div className="flex items-center gap-2 px-2 py-1 text-xs font-semibold" style={{ background: t.surfaceCard, borderBottom: `1px solid ${t.border}` }}>
        <span className="inline-block size-2 rounded-full" style={{ background: t.accent }} />
        ClearCal
        <span className="ml-auto rounded px-1" style={{ background: t.accent, color: t.onAccent }}>Today</span>
      </div>
      <div className="grid gap-1 p-2">
        {categories.slice(0, rows).map((c) => {
          const color = colors[c.id] ?? c.color
          return (
            <div key={c.id} className="flex items-center gap-1 rounded px-1 py-0.5 text-xs" style={{ background: `color-mix(in srgb, ${color} 14%, ${t.surfaceCard})`, borderInlineStart: `4px solid ${color}`, color: t.textPrimary }}>
              <CategoryIcon name={c.icon} size={12} style={{ color }} />
              {c.name}
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-1 px-2 pb-2">
        {categories.map((c) => (
          <span key={c.id} className="inline-block size-3.5 rounded-full border" style={{ background: colors[c.id] ?? c.color, borderColor: t.borderControl }} />
        ))}
      </div>
    </div>
  )
}
