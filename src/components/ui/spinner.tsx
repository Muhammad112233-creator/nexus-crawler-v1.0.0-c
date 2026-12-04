import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

interface SpinnerProps extends Omit<ComponentProps<'svg'>, 'aria-label'> {
  /** Accessible label. When omitted the spinner is decorative and hidden from screen readers. */
  label?: string
}

export function Spinner({ className, label, ...props }: SpinnerProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn('size-4 animate-spin', className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      {...props}
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
