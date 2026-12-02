import { BookOpen, Briefcase, Calendar, Dumbbell, FileText, User, Users, type LucideIcon } from 'lucide-react'

// Lucide icons available to categories (SPEC §5.1). Unknown names fall back to Calendar.
export const CATEGORY_ICONS: Record<string, LucideIcon> = { BookOpen, FileText, Users, User, Dumbbell, Briefcase, Calendar }

/** Plain names for the icon picker; the icon is always shown next to the category name too. */
export const CATEGORY_ICON_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'Calendar', label: 'Calendar' },
  { value: 'BookOpen', label: 'Book' },
  { value: 'FileText', label: 'Document' },
  { value: 'Users', label: 'Group of people' },
  { value: 'User', label: 'Person' },
  { value: 'Dumbbell', label: 'Dumbbell' },
  { value: 'Briefcase', label: 'Briefcase' },
]
