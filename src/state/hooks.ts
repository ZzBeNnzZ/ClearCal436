import { useContext } from 'react'
import type { AppSnapshot } from '../core/model/types'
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
