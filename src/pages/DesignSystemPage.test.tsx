import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MotionConfig } from 'framer-motion'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DesignSystemPage } from '@/pages/DesignSystemPage'

function renderPage() {
  return render(
    <MotionConfig reducedMotion="always">
      <TooltipProvider>
        <DesignSystemPage />
      </TooltipProvider>
    </MotionConfig>,
  )
}

describe('DesignSystemPage', () => {
  it('renders the heading and sets the document title', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Design system' })).toBeInTheDocument()
    expect(document.title).toBe('Design system · NEXUS CRAWLER')
  })

  it('gives every section an accessible name', () => {
    renderPage()
    const regions = screen.getAllByRole('region')
    expect(regions.length).toBeGreaterThanOrEqual(7)
    for (const region of regions) {
      const id = region.getAttribute('aria-labelledby')
      expect(id && document.getElementById(id)?.textContent).toBeTruthy()
    }
  })

  it('toggles the robots.txt switch with the keyboard', async () => {
    const user = userEvent.setup()
    renderPage()
    const toggle = screen.getByRole('switch', { name: 'Respect robots.txt' })
    expect(toggle).toBeChecked()
    toggle.focus()
    await user.keyboard(' ')
    expect(toggle).not.toBeChecked()
    expect(screen.getByText(/Not recommended/)).toBeInTheDocument()
  })

  it('flags an invalid seed URL and clears the flag once it is valid', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByLabelText('Seed URL')
    await user.clear(input)
    await user.type(input, 'ftp://nope')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('http:// or https://')
    await user.clear(input)
    await user.type(input, 'https://example.test')
    expect(input).toHaveAttribute('aria-invalid', 'false')
  })

  it('shows the loading state on the demo button', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Try loading state' }))
    const busy = screen.getByRole('button', { name: 'Working…' })
    expect(busy).toBeDisabled()
    expect(busy).toHaveAttribute('aria-busy', 'true')
  })
})
