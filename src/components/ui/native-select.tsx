import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** A styled native <select>: fully keyboard and screen-reader accessible with no extra code. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        'h-10 w-full min-w-0 rounded-lg border border-input bg-background/60 px-3 text-sm text-foreground',
        'focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}
