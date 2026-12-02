import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Hover and keyboard-focus tooltip (WCAG 1.4.13): dismissible with Escape without moving focus, hoverable (it sits
 * inside the wrapper, so moving the pointer onto it keeps it open), and persistent until hover or focus leaves.
 * The wrapped control keeps its own accessible name, so the tooltip text is hidden from assistive technology
 * instead of being announced twice. Use it only where the tooltip repeats the control's name.
 */
export function Tooltip({ text, align = 'end', children }: { text: string; align?: 'start' | 'end'; children: ReactNode }) {
  const wrapper = useRef<HTMLSpanElement>(null)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const el = wrapper.current
    if (!el) return
    const enter = () => {
      setHovered(true)
    }
    const leave = () => {
      setHovered(false)
      setDismissed(false)
    }
    const focusIn = () => {
      setFocused(true)
    }
    const focusOut = () => {
      setFocused(false)
      setDismissed(false)
    }
    el.addEventListener('mouseenter', enter)
    el.addEventListener('mouseleave', leave)
    el.addEventListener('focusin', focusIn)
    el.addEventListener('focusout', focusOut)
    return () => {
      el.removeEventListener('mouseenter', enter)
      el.removeEventListener('mouseleave', leave)
      el.removeEventListener('focusin', focusIn)
      el.removeEventListener('focusout', focusOut)
    }
  }, [])

  const shown = (hovered || focused) && !dismissed
  useEffect(() => {
    if (!shown) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDismissed(true)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [shown])

  return (
    <span ref={wrapper} className="relative inline-flex">
      {children}
      {shown && (
        <span
          aria-hidden="true"
          className={`absolute top-full z-30 mt-1 w-max max-w-48 rounded-lg border border-line-control bg-card px-2 py-1 text-sm text-ink ${align === 'end' ? 'right-0' : 'left-0'}`}
        >
          {text}
        </span>
      )}
    </span>
  )
}
