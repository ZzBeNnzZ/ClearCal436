import { CalendarDays, Focus, ListChecks, Settings, Sun, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

/** Main destinations (SPEC §2.1). Order is stable across pages (A11Y-014). */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/today', label: 'Today', icon: Sun },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/tasks', label: 'Tasks', icon: ListChecks },
  { to: '/focus', label: 'Focus Mode', icon: Focus },
  { to: '/settings', label: 'Settings', icon: Settings },
]
