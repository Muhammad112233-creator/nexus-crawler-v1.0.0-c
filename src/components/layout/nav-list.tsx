import { motion } from 'framer-motion'
import { NavLink, useMatch } from 'react-router-dom'
import { NAV_ITEMS, SECONDARY_NAV_ITEMS } from '@/app/navigation'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface NavEntry {
  id: string
  label: string
  path: string
  icon: (typeof NAV_ITEMS)[number]['icon']
}

interface NavListProps {
  /** Icon-only rail. Labels stay available to screen readers and appear as tooltips. */
  collapsed?: boolean
  /** Makes the animated active indicator unique when two lists are mounted at once. */
  idPrefix: string
  onNavigate?: () => void
}

function NavItemLink({
  item,
  collapsed,
  idPrefix,
  onNavigate,
}: {
  item: NavEntry
  collapsed: boolean
  idPrefix: string
  onNavigate?: () => void
}) {
  const Icon = item.icon
  // IMPORTANT: compute the active state here and pass NavLink a plain string className.
  // In collapsed mode the link is wrapped by Radix <TooltipTrigger asChild>, whose Slot merges
  // className by string-joining. A className *function* would be stringified into the DOM,
  // dropping `relative` and letting the absolute active indicator cover the whole sidebar.
  const isActive = useMatch({ path: item.path, end: true }) !== null
  const link = (
    <NavLink
      to={item.path}
      end
      onClick={onNavigate}
      className={cn(
        'relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
        isActive ? 'text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        collapsed && 'justify-center px-0',
      )}
    >
      {isActive ? (
        <motion.span
          layoutId={`nav-active-${idPrefix}`}
          aria-hidden="true"
          className="absolute inset-0 rounded-lg bg-primary/10 ring-1 ring-primary/30"
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        />
      ) : null}
      <Icon aria-hidden="true" className="relative size-[18px] shrink-0" />
      <span className={cn('relative truncate', collapsed && 'sr-only')}>{item.label}</span>
    </NavLink>
  )

  if (!collapsed) return <li>{link}</li>

  return (
    <li>
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    </li>
  )
}

export function NavList({ collapsed = false, idPrefix, onNavigate }: NavListProps) {
  return (
    <nav aria-label="Primary" className="flex flex-1 flex-col gap-4 overflow-y-auto">
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <NavItemLink key={item.id} item={item} collapsed={collapsed} idPrefix={idPrefix} onNavigate={onNavigate} />
        ))}
      </ul>
      <ul className="mt-auto flex flex-col gap-1 border-t pt-3">
        {SECONDARY_NAV_ITEMS.map((item) => (
          <NavItemLink key={item.id} item={item} collapsed={collapsed} idPrefix={idPrefix} onNavigate={onNavigate} />
        ))}
      </ul>
    </nav>
  )
}
