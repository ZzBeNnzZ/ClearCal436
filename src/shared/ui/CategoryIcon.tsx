import { Calendar, type LucideProps } from 'lucide-react'
import { CATEGORY_ICONS } from './categoryIcons'

/** Decorative category icon. Meaning is always also given as text next to it (A11Y-003). */
export function CategoryIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = CATEGORY_ICONS[name] ?? Calendar
  return <Icon aria-hidden="true" focusable="false" {...props} />
}
