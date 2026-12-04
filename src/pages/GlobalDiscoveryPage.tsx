import { useState } from 'react'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { HistoryList } from '@/features/discovery/history-list'
import { PlanTab } from '@/features/discovery/plan-tab'
import { ResultsTab } from '@/features/discovery/results-tab'
import { Tabs } from '@/features/discovery/tabs'
import { useDiscoveryStore, type SavedBrief } from '@/store/discovery-store'

export default function GlobalDiscoveryPage() {
  const [tab, setTab] = useState('plan')
  // Bumped when a saved plan is loaded, so the form rebuilds its text boxes from the new draft.
  const [formKey, setFormKey] = useState(0)

  function reuse(entry: SavedBrief) {
    useDiscoveryStore.getState().replaceDraft(entry.brief)
    setFormKey((key) => key + 1)
    setTab('plan')
  }

  return (
    <PageContainer>
      <PageHeader
        title="Global Discovery"
        description="Plan keyword searches across the public web and social platforms, crawl what you are allowed to, and see the results worldwide."
      />
      <Tabs
        label="Global Discovery sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'plan', label: 'Plan a search', panel: <PlanTab key={formKey} /> },
          { id: 'results', label: 'Results', panel: <ResultsTab /> },
          { id: 'history', label: 'Saved plans', panel: <HistoryList onReuse={reuse} /> },
        ]}
      />
    </PageContainer>
  )
}
