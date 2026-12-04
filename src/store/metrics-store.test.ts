import {
  initialMetrics,
  MAX_ACTIVITY_ENTRIES,
  MAX_LEAD_POINTS,
  useMetricsStore,
  type ActivityEntry,
} from '@/store/metrics-store'

const entry = (index: number): ActivityEntry => ({
  id: `e${index}`,
  timestamp: index,
  level: 'info',
  message: `event ${index}`,
})

describe('metrics store', () => {
  beforeEach(() => {
    useMetricsStore.getState().reset()
  })

  it('starts idle with zeroed metrics', () => {
    expect(useMetricsStore.getState().metrics).toEqual(initialMetrics)
    expect(initialMetrics.status).toBe('idle')
  })

  it('merges partial metric updates', () => {
    useMetricsStore.getState().setMetrics({ pagesProcessed: 5 })
    useMetricsStore.getState().setMetrics({ failedRequests: 1 })
    expect(useMetricsStore.getState().metrics).toMatchObject({ pagesProcessed: 5, failedRequests: 1, pagesDiscovered: 0 })
  })

  it('keeps activity newest-first and bounded', () => {
    for (let index = 0; index < MAX_ACTIVITY_ENTRIES + 50; index += 1) {
      useMetricsStore.getState().pushActivity(entry(index))
    }
    const { activity } = useMetricsStore.getState()
    expect(activity).toHaveLength(MAX_ACTIVITY_ENTRIES)
    expect(activity[0]?.id).toBe(`e${MAX_ACTIVITY_ENTRIES + 49}`)
  })

  it('keeps only the most recent lead points', () => {
    for (let index = 0; index < MAX_LEAD_POINTS + 10; index += 1) {
      useMetricsStore.getState().pushLeadPoint({ time: index, leads: index })
    }
    const { leadTimeline } = useMetricsStore.getState()
    expect(leadTimeline).toHaveLength(MAX_LEAD_POINTS)
    expect(leadTimeline[0]?.time).toBe(10)
    expect(leadTimeline.at(-1)?.time).toBe(MAX_LEAD_POINTS + 9)
  })

  it('reset clears everything', () => {
    useMetricsStore.getState().setMetrics({ uniqueLeads: 9, status: 'running' })
    useMetricsStore.getState().pushActivity(entry(1))
    useMetricsStore.getState().pushLeadPoint({ time: 1, leads: 1 })
    useMetricsStore.getState().reset()
    const state = useMetricsStore.getState()
    expect(state.metrics).toEqual(initialMetrics)
    expect(state.activity).toEqual([])
    expect(state.leadTimeline).toEqual([])
  })
})
