import { useContext } from 'react'
import { PreviewContext, type PreviewApi } from './previewContext'

export function usePreview(): PreviewApi {
  const api = useContext(PreviewContext)
  if (!api) throw new Error('usePreview must be used inside <PreviewProvider>')
  return api
}
