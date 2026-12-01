import { useContext } from 'react'
import type { AppSnapshot, LocalDate } from '../core/model/types'
import { localDateOf } from '../core/time/dates'
import { ClockContext } from './clockContext'
import { AppStoreContext, type AppStoreValue, type StoreCommands } from './context'

export function useAppStore(): AppStoreValue {
  const value = useContext(AppStoreContext)
  if (!value) throw new Error('useAppStore must be used inside <AppStoreProvider>')
  return value
}

/** The loaded snapshot. Only call from views rendered while status is "ready". */
export function useAppSnapshot(): AppSnapshot {
  const { snapshot } = useAppStore()
  if (!snapshot) throw new Error('useAppSnapshot called before the workspace was ready')
  return snapshot
}

export function useCommands(): StoreCommands {
  return useAppStore().commands
}

export function useNow(): Date {
  const now = useContext(ClockContext)
  if (!now) throw new Error('useNow must be used inside <ClockProvider>')
  return now
}

export function useTodayIn(timeZone: string): LocalDate {
  return localDateOf(useNow().toISOString(), timeZone)
}

/** Today's local date in the workspace's time zone. */
export function useToday(): LocalDate {
  const { snapshot } = useAppStore()
  return useTodayIn(snapshot?.preferences.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
}
