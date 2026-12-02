import { X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAnnounce } from './useAnnounce'
import { ToastContext, type ToastOptions } from './toastContext'

const DEFAULT_DURATION_MS = 10_000

interface ActiveToast extends ToastOptions {
  id: number
}

/**
 * Undo/status toast (FR-022, A11Y-012). Never takes focus; its message is announced politely.
 * Rendered after the app content so it follows main in Tab order. Pauses while hovered or focused.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null)
  const announce = useAnnounce()
  const nextId = useRef(0)

  const show = useCallback(
    (options: ToastOptions) => {
      nextId.current += 1
      setToast({ ...options, id: nextId.current })
      announce(options.actionLabel ? `${options.message}. ${options.actionLabel} is available after the page content.` : options.message)
    },
    [announce],
  )

  const dismiss = useCallback(() => {
    setToast(null)
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <section aria-label="Notifications" className="pointer-events-none fixed inset-x-4 bottom-4 z-40 flex justify-center sm:inset-x-auto sm:right-4">
        {toast && <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />}
      </section>
    </ToastContext.Provider>
  )
}

function ToastItem({ toast, onDismiss }: { toast: ActiveToast; onDismiss: () => void }) {
  const duration = toast.durationMs ?? DEFAULT_DURATION_MS
  const remaining = useRef(duration)
  const startedAt = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  const start = useCallback(() => {
    window.clearTimeout(timer.current)
    startedAt.current = Date.now()
    timer.current = window.setTimeout(onDismiss, remaining.current)
  }, [onDismiss])

  const pause = useCallback(() => {
    window.clearTimeout(timer.current)
    remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current))
  }, [])

  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    start()
    // Hovering or focusing anything inside the toast pauses the timer (WCAG 2.2.1); leaving resumes it.
    const el = container.current
    const onFocusOut = (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node && el?.contains(event.relatedTarget))) start()
    }
    el?.addEventListener('mouseenter', pause)
    el?.addEventListener('mouseleave', start)
    el?.addEventListener('focusin', pause)
    el?.addEventListener('focusout', onFocusOut)
    return () => {
      window.clearTimeout(timer.current)
      el?.removeEventListener('mouseenter', pause)
      el?.removeEventListener('mouseleave', start)
      el?.removeEventListener('focusin', pause)
      el?.removeEventListener('focusout', onFocusOut)
    }
  }, [start, pause])

  return (
    <div
      ref={container}
      className="toast-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border border-line-control bg-ink px-4 py-3 text-page sm:w-auto"
    >
      <p className="flex-1">{toast.message}</p>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={() => {
            toast.onAction?.()
            onDismiss()
          }}
          className="min-h-11 rounded-lg px-3 font-semibold underline underline-offset-2 hover:bg-page/20"
        >
          {toast.actionLabel}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-page/20"
      >
        <X aria-hidden="true" size={18} />
      </button>
    </div>
  )
}
