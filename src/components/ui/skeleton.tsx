import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Placeholder block with a soft shimmer. Decorative, so hidden from assistive tech. */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        'relative overflow-hidden rounded-md bg-muted/80',
        'before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer',
        'before:bg-linear-to-r before:from-transparent before:via-white/6 before:to-transparent',
        className,
      )}
      {...props}
    />
  )
}
