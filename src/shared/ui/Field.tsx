import { CircleAlert } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export interface FieldControlProps {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
  required?: boolean
}

export interface FieldProps {
  label: string
  hint?: string
  error?: string | undefined
  required?: boolean
  /** Stable id for the control, e.g. so an error summary can link to it. */
  id?: string
  children: (props: FieldControlProps) => ReactNode
}

/** Label + hint + error wiring for any native control (A11Y-005). Required is stated in text, not only with color or "*". */
export function Field({ label, hint, error, required = false, id: givenId, children }: FieldProps) {
  const generatedId = useId()
  const id = givenId ?? generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')

  const controlProps: FieldControlProps = { id }
  if (describedBy) controlProps['aria-describedby'] = describedBy
  if (error) controlProps['aria-invalid'] = true
  if (required) controlProps.required = true

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium text-ink">
        {label}
        {required && <span className="ml-1 font-normal text-ink-muted">(required)</span>}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {children(controlProps)}
      {error && (
        <p id={errorId} className="flex items-start gap-1 text-sm text-danger">
          <CircleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
          <span>
            <span className="sr-only">Error:</span> {error}
          </span>
        </p>
      )}
    </div>
  )
}
