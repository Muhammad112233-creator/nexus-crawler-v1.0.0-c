import { motion } from 'framer-motion'
import { ChevronsLeft, ChevronsRight, ShieldCheck } from 'lucide-react'
import { LogoMark, Wordmark } from '@/components/brand/logo'
import { NavList } from '@/components/layout/nav-list'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useUiStore } from '@/store/ui-store'

export const SIDEBAR_EXPANDED_WIDTH = 264
export const SIDEBAR_COLLAPSED_WIDTH = 72

/** Desktop sidebar (lg and up). Phones and tablets use MobileNav instead. */
export function Sidebar() {
  const collapsed = useUiStore((state) => state.sidebarCollapsed)
  const toggleSidebar = useUiStore((state) => state.toggleSidebar)
  const ToggleIcon = collapsed ? ChevronsRight : ChevronsLeft
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH }}
      transition={{ duration: 0.25, ease: 'easeInOut' }}
      data-collapsed={collapsed}
      className="glass sticky top-0 hidden h-screen shrink-0 flex-col gap-4 overflow-hidden border-0 border-r p-3 lg:flex"
    >
      <div className="flex h-10 items-center px-1.5">
        {collapsed ? <LogoMark /> : <Wordmark size="sm" />}
      </div>

      <NavList collapsed={collapsed} idPrefix="desktop" />

      <div className="flex flex-col gap-2 border-t pt-3">
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="flex h-9 items-center justify-center text-success"
                role="img"
                aria-label="Local only: your data stays in this browser"
                tabIndex={0}
              >
                <ShieldCheck className="size-[18px]" aria-hidden="true" />
              </span>
            </TooltipTrigger>
            <TooltipContent side="right">Local only: your data stays in this browser.</TooltipContent>
          </Tooltip>
        ) : (
          <p className="flex items-start gap-2 px-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <span>Local only. Leads and settings stay in this browser.</span>
          </p>
        )}
        <Button
          variant="ghost"
          size={collapsed ? 'icon' : 'default'}
          className={collapsed ? 'mx-auto' : 'justify-start text-muted-foreground'}
          onClick={toggleSidebar}
          aria-expanded={!collapsed}
          aria-label={collapsed ? toggleLabel : undefined}
        >
          <ToggleIcon aria-hidden="true" />
          {collapsed ? null : toggleLabel}
        </Button>
      </div>
    </motion.aside>
  )
}
