import { useContext } from 'react'
import { ViewOptionsContext, type ViewOptionsApi } from './viewOptionsContext'

export function useViewOptions(): ViewOptionsApi {
  const value = useContext(ViewOptionsContext)
  if (!value) throw new Error('useViewOptions must be used inside <ViewOptionsProvider>')
  return value
}
