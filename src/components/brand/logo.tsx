import { useId } from 'react'
import { cn } from '@/lib/utils'

interface LogoMarkProps {
  className?: string
}

/** The NEXUS hexagon-node mark. Decorative: pair it with visible text. */
export function LogoMark({ className }: LogoMarkProps) {
  const gradientId = useId()
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cn('size-8', className)}>
      <defs>
        <linearGradient id={gradientId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00d4ff" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <path
        d="M32 9 52 20.5v23L32 55 12 43.5v-23L32 9Z"
        stroke={`url(#${gradientId})`}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="32" r="5" fill={`url(#${gradientId})`} />
      <path
        d="M32 27V9M36.5 34.5 52 43.5M27.5 34.5 12 43.5"
        stroke={`url(#${gradientId})`}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

interface WordmarkProps extends LogoMarkProps {
  size?: 'sm' | 'md'
}

export function Wordmark({ className, size = 'md' }: WordmarkProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cn('font-bold whitespace-nowrap', size === 'sm' ? 'text-sm tracking-[0.16em]' : 'text-lg tracking-[0.18em]')}>
        NEXUS <span className="text-gradient">CRAWLER</span>
      </span>
    </span>
  )
}
