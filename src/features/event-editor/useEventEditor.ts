import { useContext } from 'react'
import { EventEditorContext, type EventEditorApi } from './editorContext'

export function useEventEditor(): EventEditorApi {
  const api = useContext(EventEditorContext)
  if (!api) throw new Error('useEventEditor must be used inside <EventEditorProvider>')
  return api
}
