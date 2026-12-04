import { render } from '@testing-library/react'
import { MotionConfig } from 'framer-motion'
import { MemoryRouter } from 'react-router-dom'
import { App } from '@/App'
import { initialCrawlSession, useCrawlStore } from '@/store/crawl-store'
import { RULES_STORAGE_KEY, useRulesStore } from '@/store/rules-store'
import { DRAFT_STORAGE_KEY, useCrawlDraftStore } from '@/store/crawl-draft-store'
import { LEAD_SETTINGS_KEY, useLeadSettingsStore } from '@/store/lead-settings-store'
import { DISCOVERY_KEY, useDiscoveryStore } from '@/store/discovery-store'
import { useHistoryStore } from '@/store/history-store'
import { useLeadsStore } from '@/store/leads-store'
import { initialPersistence, usePersistenceStore } from '@/store/persistence-store'
import { initialMetrics, useMetricsStore } from '@/store/metrics-store'
import { UI_STORAGE_KEY, useUiStore } from '@/store/ui-store'

/** Renders the full application at a route, with Framer Motion layout animation disabled. */
export function renderApp(path = '/') {
  return render(
    <MotionConfig reducedMotion="always">
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </MotionConfig>,
  )
}

/** Puts the global stores and localStorage back to a clean state. Call from beforeEach. */
export function resetAppState() {
  window.localStorage.removeItem(UI_STORAGE_KEY)
  useUiStore.setState({ sidebarCollapsed: false, mobileNavOpen: false })
  useMetricsStore.setState({ metrics: initialMetrics, activity: [], leadTimeline: [] })
  window.localStorage.removeItem(DRAFT_STORAGE_KEY)
  window.localStorage.removeItem(RULES_STORAGE_KEY)
  useRulesStore.getState().reset()
  window.localStorage.removeItem(LEAD_SETTINGS_KEY)
  useLeadSettingsStore.getState().reset()
  useLeadsStore.getState().clearAll()
  useLeadsStore.getState().clearSuppressions()
  window.localStorage.removeItem(DISCOVERY_KEY)
  useDiscoveryStore.getState().reset()
  useHistoryStore.setState({ entries: [] })
  usePersistenceStore.setState({ ...initialPersistence })
  useCrawlDraftStore.getState().reset()
  useCrawlStore.setState({ ...initialCrawlSession })
}
