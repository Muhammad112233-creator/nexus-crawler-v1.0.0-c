import { Route, Routes } from 'react-router-dom'
import { NAV_ITEMS, SECONDARY_NAV_ITEMS } from '@/app/navigation'
import { getPageComponent, NotFoundComponent } from '@/app/routes'
import { AppShell } from '@/components/layout/app-shell'
import { TooltipProvider } from '@/components/ui/tooltip'

/**
 * Application routes. The router itself (HashRouter) is provided by main.tsx so tests can
 * mount <App /> inside a MemoryRouter.
 */
export function App() {
  return (
    <TooltipProvider>
      <Routes>
        <Route element={<AppShell />}>
          {[...NAV_ITEMS, ...SECONDARY_NAV_ITEMS].map((item) => {
            const Page = getPageComponent(item.id)
            return item.path === '/' ? (
              <Route key={item.id} index element={<Page />} />
            ) : (
              <Route key={item.id} path={item.path} element={<Page />} />
            )
          })}
          <Route path="*" element={<NotFoundComponent />} />
        </Route>
      </Routes>
    </TooltipProvider>
  )
}
