import { X } from 'lucide-react'
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { focusFallback, getFocusable } from '../a11y/focus'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  /** Element to focus on open. Defaults to the first focusable element in the content. */
  initialFocusRef?: RefObject<HTMLElement | null>
  role?: 'dialog' | 'alertdialog'
  children?: ReactNode
  footer?: ReactNode
  /** Wider panel for content such as a schedule comparison. */
  wide?: boolean
}

/**
 * Modal dialog (A11Y-002, AT-26): native <dialog> + showModal, focus moves in on open, Tab stays inside,
 * Escape closes, and focus returns to the opener (or the page heading if the opener is gone).
 */
export function Dialog({ open, ...rest }: DialogProps) {
  if (!open) return null
  return <OpenDialog {...rest} />
}

function OpenDialog({ onClose, title, description, initialFocusRef, role = 'dialog', children, footer, wide = false }: Omit<DialogProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const active = document.activeElement
    // <body> means the opener was already removed (e.g. its item was deleted); fall back to the page heading on close.
    const opener = active instanceof HTMLElement && active !== document.body ? active : null
    if (!dialog.open) dialog.showModal()
    const target = initialFocusRef?.current ?? getFocusable(dialog)[0]
    target?.focus()

    // Browsers fire "cancel" for Escape and other close requests; keep React in control of `open`.
    const onCancel = (event: Event) => {
      event.preventDefault()
      onCloseRef.current()
    }
    dialog.addEventListener('cancel', onCancel)
    return () => {
      dialog.removeEventListener('cancel', onCancel)
      if (dialog.open) dialog.close()
      if (opener?.isConnected) opener.focus()
      else focusFallback()
    }
    // Run once per opening; initialFocusRef is read only at open time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Tab' || !ref.current) return
    const focusable = getFocusable(ref.current)
    const first = focusable[0]
    const last = focusable.at(-1)
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    // The dialog element handles Escape and Tab wrapping for its own content.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      role={role === 'alertdialog' ? 'alertdialog' : undefined}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onKeyDown={onKeyDown}
      className={`m-auto ${wide ? 'w-[min(52rem,calc(100vw-2rem))]' : 'w-[min(32rem,calc(100vw-2rem))]'} max-h-[calc(100dvh-2rem)] overflow-auto rounded-xl border border-line bg-card p-0 text-ink`}
    >
      <div className="relative p-6">
        <h2 id={titleId} className="pr-12 text-xl font-semibold">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="mt-2 text-ink-muted">
            {description}
          </p>
        )}
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
        {/* Last in DOM so Tab reaches the content first; placed top-right visually. */}
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="absolute top-4 right-4 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink hover:bg-muted-surface"
        >
          <X aria-hidden="true" size={20} />
        </button>
      </div>
    </dialog>
  )
}
