import { useEffect, useRef, useState } from 'react'
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from 'framer-motion'
import { formatNumber } from '@/lib/format'

interface AnimatedNumberProps {
  value: number
  /** Receives the in-flight (possibly fractional) value; round inside if you need integers. */
  format?: (value: number) => string
  className?: string
}

const defaultFormat = (value: number) => formatNumber(Math.round(value))

/**
 * Counts smoothly from the previous value to the new one.
 *
 * - The animation is purely visual and driven by a Framer Motion value; it never feeds back
 *   into crawler state, so it cannot slow the crawl down.
 * - Screen readers get the final value in a visually hidden node instead of every tick.
 * - With prefers-reduced-motion the number simply jumps to the new value.
 */
export function AnimatedNumber({ value, format = defaultFormat, className }: AnimatedNumberProps) {
  const reduceMotion = useReducedMotion()
  const motionValue = useMotionValue(value)
  const [display, setDisplay] = useState(() => format(value))
  const formatRef = useRef(format)

  useEffect(() => {
    formatRef.current = format
  })

  useMotionValueEvent(motionValue, 'change', (latest) => {
    setDisplay(formatRef.current(latest))
  })

  useEffect(() => {
    if (reduceMotion) {
      motionValue.set(value)
      return
    }
    const controls = animate(motionValue, value, { duration: 0.6, ease: 'easeOut' })
    return () => controls.stop()
  }, [value, reduceMotion, motionValue])

  return (
    <>
      <span aria-hidden="true" className={className}>
        {display}
      </span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}
