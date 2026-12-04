import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { LAND } from '@/features/analytics/land'
import { project, type CountryBubble } from '@/analytics/geo'
import { formatNumber } from '@/lib/format'

const W = 720
const H = 360

interface WorldMapProps {
  bubbles: readonly CountryBubble[]
  notPlaced: number
  noCountry: number
}

/**
 * Bubble map. Each bubble sits at the approximate centre of a country and its area follows the number of leads whose
 * country field names it. No borders, no street-level position and nothing is looked up. Every bubble is a
 * keyboard-focusable control and the same numbers are listed beneath, so the map is never the only way to read them.
 */
export function WorldMap({ bubbles, notPlaced, noCountry }: WorldMapProps) {
  const reduce = useReducedMotion()
  const [active, setActive] = useState<string | null>(null)
  const max = Math.max(...bubbles.map((bubble) => bubble.count), 1)
  const radius = (count: number) => 5 + Math.sqrt(count / max) * 17
  const land = useMemo(
    () => LAND.map((ring) => ring.map(([lon, lat]) => {
      const { x, y } = project(lat, lon, W, H)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    }).join(' ')),
    [],
  )
  const selected = bubbles.find((bubble) => bubble.name === active) ?? null
  // Draw large bubbles first so small ones stay visible on top of them.
  const drawOrder = [...bubbles].sort((a, b) => b.count - a.count)

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-lg border bg-background/60">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="group" aria-label={`World map with ${bubbles.length} countries marked`}>
          {[-120, -60, 0, 60, 120].map((lon) => (
            <line key={lon} x1={project(0, lon, W, H).x} x2={project(0, lon, W, H).x} y1={0} y2={H} stroke="var(--color-border)" strokeWidth={1} />
          ))}
          {[-60, -30, 0, 30, 60].map((lat) => (
            <line key={lat} y1={project(lat, 0, W, H).y} y2={project(lat, 0, W, H).y} x1={0} x2={W} stroke="var(--color-border)" strokeWidth={lat === 0 ? 1.5 : 1} />
          ))}
          {land.map((points, index) => (
            <polygon key={index} points={points} fill="var(--color-muted)" fillOpacity={0.7} stroke="var(--color-border)" strokeWidth={1} strokeLinejoin="round" />
          ))}
          {drawOrder.map((bubble, index) => {
            const { x, y } = project(bubble.lat, bubble.lon, W, H)
            const isActive = bubble.name === active
            return (
              <motion.g
                key={bubble.name}
                tabIndex={0}
                role="button"
                aria-label={`${bubble.name}: ${formatNumber(bubble.count)} lead${bubble.count === 1 ? '' : 's'}`}
                aria-pressed={isActive}
                className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-foreground"
                initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: reduce ? 0 : 0.35, delay: reduce ? 0 : index * 0.04 }}
                style={{ transformOrigin: `${x}px ${y}px`, transformBox: 'view-box' }}
                onClick={() => setActive(isActive ? null : bubble.name)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setActive(isActive ? null : bubble.name)
                  }
                  if (event.key === 'Escape') setActive(null)
                }}
                onMouseEnter={() => setActive(bubble.name)}
                onMouseLeave={() => setActive(null)}
              >
                <circle cx={x} cy={y} r={radius(bubble.count)} fill="var(--color-primary)" fillOpacity={isActive ? 0.55 : 0.32} stroke="var(--color-primary)" strokeWidth={isActive ? 2.5 : 1.5} />
                <title>{`${bubble.name}: ${formatNumber(bubble.count)}`}</title>
              </motion.g>
            )
          })}
        </svg>
        {selected ? (
          <p role="status" className="absolute top-2 left-2 rounded-md border bg-popover px-2.5 py-1 text-xs shadow-sm">
            <strong>{selected.name}</strong> · {formatNumber(selected.count)} lead{selected.count === 1 ? '' : 's'}
          </p>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Bubbles mark approximate country centres, sized by number of leads. The land outline is simplified decoration, not a border map.
        {notPlaced > 0 ? ` ${formatNumber(notPlaced)} lead${notPlaced === 1 ? ' names' : 's name'} a country this app does not recognise, so ${notPlaced === 1 ? 'it is' : 'they are'} not on the map.` : ''}
        {noCountry > 0 ? ` ${formatNumber(noCountry)} lead${noCountry === 1 ? ' has' : 's have'} no country.` : ''}
      </p>
    </div>
  )
}
