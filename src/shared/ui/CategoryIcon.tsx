import { BookOpen, Briefcase, Calendar, Dumbbell, FileText, User, Users, type LucideIcon, type LucideProps } from 'lucide-react'

// Lucide icons available to categories (SPEC §5.1). Unknown names fall back to Calendar.
const ICONS: Record<string, LucideIcon> = { BookOpen, FileText, Users, User, Dumbbell, Briefcase, Calendar }

/** Decorative category icon. Meaning is always also given as text next to it (A11Y-003). */
export function CategoryIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = ICONS[name] ?? Calendar
  return <Icon aria-hidden="true" focusable="false" {...props} />
}
