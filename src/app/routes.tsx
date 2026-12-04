import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { NAV_ITEMS } from '@/app/navigation'

type PageComponent = LazyExoticComponent<ComponentType>

/**
 * Lazily loaded page for each navigation id. Keyed by NAV_ITEMS ids, and a test
 * asserts every nav item has an entry, so the sidebar and router cannot drift apart.
 */
export const pageComponents: Record<string, PageComponent> = {
  dashboard: lazy(() => import('@/pages/DashboardPage')),
  'new-crawl': lazy(() => import('@/pages/NewCrawlPage')),
  'live-crawler': lazy(() => import('@/pages/LiveCrawlerPage')),
  'lead-explorer': lazy(() => import('@/pages/LeadExplorerPage')),
  'global-discovery': lazy(() => import('@/pages/GlobalDiscoveryPage')),
  'extraction-rules': lazy(() => import('@/pages/ExtractionRulesPage')),
  'crawl-history': lazy(() => import('@/pages/CrawlHistoryPage')),
  'export-center': lazy(() => import('@/pages/ExportCenterPage')),
  settings: lazy(() => import('@/pages/SettingsPage')),
  'design-system': lazy(() => import('@/pages/DesignSystemPage')),
}

export const NotFoundComponent: PageComponent = lazy(() => import('@/pages/NotFoundPage'))

export function getPageComponent(id: string): PageComponent {
  const component = pageComponents[id]
  if (!component) throw new Error(`No page registered for navigation id "${id}"`)
  return component
}

export const registeredPageIds: readonly string[] = [...NAV_ITEMS.map((item) => item.id), 'design-system']
