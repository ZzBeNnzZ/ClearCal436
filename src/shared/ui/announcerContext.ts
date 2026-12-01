import { createContext } from 'react'

export type Politeness = 'polite' | 'assertive'
export type Announce = (message: string, politeness?: Politeness) => void

export const AnnouncerContext = createContext<Announce | null>(null)
