import { useEffect, useRef, type MouseEvent } from 'react'

export interface SummaryError {
  fieldId: string
  message: string
}

/**
 * Form error summary (A11Y-005, CLAUDE.md §3.6): receives focus when shown, links move focus to each field.
 * `attempt` changes on every failed submit so focus moves again even if the errors are the same.
 */
export function ErrorSummary({ errors, attempt }: { errors: readonly SummaryError[]; attempt: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (errors.length > 0) ref.current?.focus()
  }, [attempt, errors.length])

  if (errors.length === 0) return null

  function jump(e: MouseEvent<HTMLAnchorElement>, fieldId: string) {
    e.preventDefault()
    document.getElementById(fieldId)?.focus()
  }

  const title = `Fix ${String(errors.length)} ${errors.length === 1 ? 'problem' : 'problems'}`
  return (
    <div ref={ref} role="alert" tabIndex={-1} aria-labelledby="error-summary-title" className="mb-4 rounded-lg border-2 border-danger bg-card p-4">
      <h3 id="error-summary-title" className="font-semibold text-danger">
        {title}
      </h3>
      <ul className="mt-2 list-disc pl-5">
        {errors.map((e) => (
          <li key={e.fieldId}>
            <a
              href={`#${e.fieldId}`}
              onClick={(event) => {
                jump(event, e.fieldId)
              }}
              className="text-danger underline underline-offset-2"
            >
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
