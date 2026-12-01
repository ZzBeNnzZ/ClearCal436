import { useContext } from 'react'
import { AnnouncerContext, type Announce } from './announcerContext'

export function useAnnounce(): Announce {
  const announce = useContext(AnnouncerContext)
  if (!announce) throw new Error('useAnnounce must be used inside <AnnouncerProvider>')
  return announce
}
