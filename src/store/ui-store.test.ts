import { UI_STORAGE_KEY, useUiStore } from '@/store/ui-store'

describe('ui store', () => {
  beforeEach(() => {
    window.localStorage.removeItem(UI_STORAGE_KEY)
    useUiStore.setState({ sidebarCollapsed: false, mobileNavOpen: false })
  })

  it('toggles and sets the sidebar state', () => {
    useUiStore.getState().toggleSidebar()
    expect(useUiStore.getState().sidebarCollapsed).toBe(true)
    useUiStore.getState().setSidebarCollapsed(false)
    expect(useUiStore.getState().sidebarCollapsed).toBe(false)
  })

  it('persists only the sidebar preference, never the transient drawer state', () => {
    useUiStore.getState().setSidebarCollapsed(true)
    useUiStore.getState().setMobileNavOpen(true)
    const saved = JSON.parse(window.localStorage.getItem(UI_STORAGE_KEY) ?? '{}') as {
      state?: Record<string, unknown>
    }
    expect(saved.state).toEqual({ sidebarCollapsed: true })
  })
})
