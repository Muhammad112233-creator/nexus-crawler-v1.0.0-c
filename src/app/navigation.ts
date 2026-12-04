import {
  Download,
  Globe,
  History,
  LayoutDashboard,
  Palette,
  Radar,
  Rocket,
  Settings,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  id: string
  label: string
  /** Route path. Hash routing means the browser URL is `#/path`. */
  path: string
  icon: LucideIcon
  /** One-line description used by page headers and the route announcer. */
  description: string
  /** Stage of the build plan in which the page becomes fully functional. */
  stage: number
}

/** The eight application modules, in sidebar order. */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    description: 'Live crawl metrics, activity and lead discovery at a glance.',
    stage: 2,
  },
  {
    id: 'new-crawl',
    label: 'New Crawl',
    path: '/new-crawl',
    icon: Rocket,
    description: 'Configure seed URLs, limits and the authorization checklist.',
    stage: 3,
  },
  {
    id: 'live-crawler',
    label: 'Live Crawler',
    path: '/live-crawler',
    icon: Radar,
    description: 'Watch the current crawl and control start, pause, resume and stop.',
    stage: 3,
  },
  {
    id: 'lead-explorer',
    label: 'Lead Explorer',
    path: '/leads',
    icon: Users,
    description: 'Review, filter, suppress and delete collected business leads.',
    stage: 5,
  },
  {
    id: 'global-discovery',
    label: 'Global Discovery',
    path: '/discovery',
    icon: Globe,
    description: 'Plan keyword searches, see worldwide results and keyword analytics.',
    stage: 7,
  },
  {
    id: 'extraction-rules',
    label: 'Extraction Rules',
    path: '/extraction-rules',
    icon: SlidersHorizontal,
    description: 'Define CSS selectors and preview what they extract.',
    stage: 4,
  },
  {
    id: 'crawl-history',
    label: 'Crawl History',
    path: '/history',
    icon: History,
    description: 'Past crawl sessions with statistics and logs.',
    stage: 6,
  },
  {
    id: 'export-center',
    label: 'Export Center',
    path: '/export',
    icon: Download,
    description: 'Export your local leads to CSV or JSON.',
    stage: 6,
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    description: 'Interface, crawler defaults and local data controls.',
    stage: 6,
  },
]

/** Secondary destinations shown below the main modules. */
export const SECONDARY_NAV_ITEMS: readonly Pick<NavItem, 'id' | 'label' | 'path' | 'icon' | 'description'>[] = [
  {
    id: 'design-system',
    label: 'Design system',
    path: '/design-system',
    icon: Palette,
    description: 'Colours, typography and UI components.',
  },
]

export const APP_NAME = 'NEXUS CRAWLER'

/** Finds the nav item for a pathname, matching exactly (the app has no nested routes yet). */
export function findNavItem(pathname: string): Pick<NavItem, 'label' | 'description'> | undefined {
  return [...NAV_ITEMS, ...SECONDARY_NAV_ITEMS].find((item) => item.path === pathname)
}
