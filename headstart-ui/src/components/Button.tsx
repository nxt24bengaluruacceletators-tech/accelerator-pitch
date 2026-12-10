import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'dark' | 'secondary' | 'ghost'

const variantClass: Record<Variant, string> = {
  primary: 'bg-brand-accent text-text-inverse hover:bg-brand-accent-strong disabled:opacity-50',
  dark: 'bg-brand-ink text-text-inverse hover:opacity-90 disabled:opacity-50',
  secondary: 'bg-bg-surface text-text-primary border border-border hover:bg-bg-subtle disabled:opacity-50',
  ghost: 'text-text-secondary hover:text-text-primary',
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-chip px-4 py-2 text-body-medium transition-colors ${variantClass[variant]} ${className}`}
      {...props}
    />
  )
}
