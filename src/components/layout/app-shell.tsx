import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { MobileNav, Topbar } from '@/components/layout/mobile-nav'
import { PageSkeleton } from '@/components/layout/page-skeleton'
import { RouteAnnouncer } from '@/components/layout/route-announcer'
import { Sidebar } from '@/components/layout/sidebar'
import { useUiStore } from '@/store/ui-store'

/** Application frame: sidebar (desktop), top bar and drawer (mobile), and the routed page. */
export function AppShell() {
  const { pathname } = useLocation()
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen)

  // Any navigation closes the mobile drawer, however it was triggered.
  useEffect(() => {
    setMobileNavOpen(false)
  }, [pathname, setMobileNavOpen])

  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        onClick={(event) => {
          // Hash routing owns the URL hash, so move focus instead of changing location.hash.
          event.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="sr-only rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Skip to main content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <MobileNav />
      <RouteAnnouncer />
    </div>
  )
}
