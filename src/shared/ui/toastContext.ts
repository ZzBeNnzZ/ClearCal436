import { createContext } from 'react'

export interface ToastOptions {
  message: string
  actionLabel?: string
  onAction?: () => void
  /** Default 10 000 ms. The timer pauses while the toast is hovered or focused. */
  durationMs?: number
}

export const ToastContext = createContext<((toast: ToastOptions) => void) | null>(null)
