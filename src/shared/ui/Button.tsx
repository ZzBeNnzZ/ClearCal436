import type { ButtonHTMLAttributes, Ref } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet'

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg px-4 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60'

const variants: Record<ButtonVariant, string> = {
  primary: 'min-h-11 bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'min-h-11 border border-line-control bg-card text-ink hover:bg-muted-surface',
  danger: 'min-h-11 bg-danger text-on-accent hover:opacity-90',
  quiet: 'min-h-10 text-ink hover:bg-muted-surface',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  ref?: Ref<HTMLButtonElement>
}

/** Native button with design-system variants. Always type="button" unless a form submit is intended. */
export function Button({ variant = 'secondary', className = '', type = 'button', ref, ...props }: ButtonProps) {
  return <button ref={ref} type={type} className={`${base} ${variants[variant]} ${className}`} {...props} />
}
