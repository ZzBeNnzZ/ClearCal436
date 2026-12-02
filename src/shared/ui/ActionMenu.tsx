import { EllipsisVertical } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

export interface ActionMenuItem {
  label: string
  onSelect: () => void
  tone?: 'default' | 'danger'
}

/**
 * Three-dot menu button following the ARIA menu button pattern: Enter, Space or ArrowDown opens on the first item,
 * ArrowUp on the last; arrows, Home and End move; Escape closes and returns focus to the button; Tab or a click
 * outside closes without trapping focus. Choosing an item closes the menu and returns focus to the button *before*
 * the action runs, so a dialog the action opens returns focus to a control that still exists.
 */
export function ActionMenu({ label, items }: { label: string; items: readonly ActionMenuItem[] }) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const root = useRef<HTMLSpanElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const pendingFocus = useRef<'first' | 'last'>('first')

  const focusItem = useCallback((index: number) => {
    const count = itemRefs.current.length
    if (count === 0) return
    itemRefs.current[((index % count) + count) % count]?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    focusItem(pendingFocus.current === 'first' ? 0 : -1)
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    const onFocusOut = (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget))) setOpen(false)
    }
    const el = root.current
    document.addEventListener('pointerdown', onPointerDown)
    el?.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      el?.removeEventListener('focusout', onFocusOut)
    }
  }, [open, focusItem])

  function openWith(which: 'first' | 'last') {
    pendingFocus.current = which
    setOpen(true)
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      openWith('first')
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      openWith('last')
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = itemRefs.current.findIndex((el) => el === document.activeElement)
    if (event.key === 'ArrowDown') focusItem(current + 1)
    else if (event.key === 'ArrowUp') focusItem(current - 1)
    else if (event.key === 'Home') focusItem(0)
    else if (event.key === 'End') focusItem(-1)
    else if (event.key === 'Escape') {
      setOpen(false)
      trigger.current?.focus()
    } else return
    event.preventDefault()
  }

  function choose(item: ActionMenuItem) {
    setOpen(false)
    trigger.current?.focus()
    window.setTimeout(item.onSelect, 0)
  }

  return (
    <span ref={root} className="relative inline-flex">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          if (open) setOpen(false)
          else openWith('first')
        }}
        onKeyDown={onTriggerKeyDown}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-muted-surface hover:text-ink"
      >
        <EllipsisVertical aria-hidden="true" size={18} />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label={label} onKeyDown={onMenuKeyDown} tabIndex={-1} className="absolute top-full right-0 z-20 mt-1 w-max min-w-44 rounded-lg border border-line-control bg-card p-1">
          {items.map((item, index) => (
            <button
              key={item.label}
              ref={(el) => {
                itemRefs.current[index] = el
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                choose(item)
              }}
              className={`flex min-h-11 w-full items-center rounded-md px-3 text-left font-medium hover:bg-muted-surface focus:bg-muted-surface ${item.tone === 'danger' ? 'text-danger' : 'text-ink'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </span>
  )
}
