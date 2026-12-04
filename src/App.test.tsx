import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NAV_ITEMS } from '@/app/navigation'
import { renderApp, resetAppState } from '@/test/render-app'
import { UI_STORAGE_KEY } from '@/store/ui-store'

describe('App shell and routing', () => {
  beforeEach(() => {
    resetAppState()
  })

  it('renders the dashboard at the root with main landmark, skip link and primary navigation', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([...NAV_ITEMS.map((item) => item.label), 'Design system'])
  })

  it.each(NAV_ITEMS.map((item) => [item.label, item.path] as const))(
    'routes %s (%s) to its page with one h1 and a matching document title',
    async (label, path) => {
      renderApp(path)
      expect(await screen.findByRole('heading', { level: 1, name: label })).toBeInTheDocument()
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
      expect(document.title).toBe(`${label} · NEXUS CRAWLER`)
    },
  )

  it('shows a not-found page with a way home for unknown addresses', async () => {
    renderApp('/definitely/not/a/page')
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to dashboard' })).toHaveAttribute('href', '/')
  })

  it('marks the current page with aria-current', async () => {
    renderApp('/leads')
    await screen.findByRole('heading', { level: 1, name: 'Lead Explorer' })
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    expect(within(nav).getByRole('link', { name: 'Lead Explorer' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
  })

  it('navigates by clicking and announces the new page to screen readers', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    await user.click(within(nav).getByRole('link', { name: 'Export Center' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Export Center' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Navigated to Export Center')).toBeInTheDocument())
  })

  it('collapses and expands the sidebar, keeping link names and persisting the choice', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })

    const collapse = screen.getByRole('button', { name: 'Collapse sidebar' })
    expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await user.click(collapse)

    const expand = screen.getByRole('button', { name: 'Expand sidebar' })
    expect(expand).toHaveAttribute('aria-expanded', 'false')
    expect(document.querySelector('aside')).toHaveAttribute('data-collapsed', 'true')
    // Labels are visually hidden but still part of each link's accessible name.
    expect(within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('link', { name: 'Dashboard' })).toBeVisible()
    expect(window.localStorage.getItem(UI_STORAGE_KEY)).toContain('"sidebarCollapsed":true')

    await user.click(expand)
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
  })

  it('keeps nav link classes intact when collapsed (tooltip wrapper must not stringify className)', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    for (const link of within(nav).getAllByRole('link')) {
      // `relative` anchors the absolutely positioned active indicator to the link itself.
      expect(link).toHaveClass('relative')
      expect(link.className).not.toMatch(/=>|isActive|function/)
    }
    const active = within(nav).getByRole('link', { name: 'Dashboard' })
    expect(active).toHaveAttribute('aria-current', 'page')
    // Exactly one indicator exists and it lives inside the active link.
    expect(nav.querySelectorAll('span.absolute.inset-0')).toHaveLength(1)
    expect(active.querySelector('span.absolute.inset-0')).not.toBeNull()
  })

  it('opens the mobile drawer as a labelled dialog, closes it on Escape, and closes it after navigating', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    let dialog = await screen.findByRole('dialog', { name: 'Navigation' })
    expect(within(dialog).getByRole('link', { name: 'Settings' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    dialog = await screen.findByRole('dialog', { name: 'Navigation' })
    await user.click(within(dialog).getByRole('link', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('lets the Settings page control the sidebar preference', async () => {
    const user = userEvent.setup()
    renderApp('/settings')
    const toggle = await screen.findByRole('switch', { name: 'Collapse the sidebar' })
    expect(toggle).not.toBeChecked()
    await user.click(toggle)
    expect(toggle).toBeChecked()
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
  })
})
