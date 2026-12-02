import { useEffect, useRef, type ReactNode } from 'react'

/** A step's heading. It takes focus when the step appears, so keyboard and screen reader users land on the new content. */
export function StepHeading({ children, focus = true }: { children: ReactNode; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  return (
    <h3 ref={ref} tabIndex={-1} className="text-lg font-semibold">
      {children}
    </h3>
  )
}
