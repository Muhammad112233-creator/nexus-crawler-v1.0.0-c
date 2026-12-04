import { render, screen, waitFor } from '@testing-library/react'
import { AnimatedNumber } from '@/features/dashboard/animated-number'

// Default setup: matchMedia reports no reduced-motion preference, so the count animates.
describe('AnimatedNumber with motion enabled', () => {
  it('gives screen readers the final value immediately, before the animation finishes', () => {
    const { rerender } = render(<AnimatedNumber value={0} />)
    rerender(<AnimatedNumber value={1000} />)
    expect(screen.getByText('1,000', { selector: '.sr-only' })).toBeInTheDocument()
  })

  it('animates the visible number and settles exactly on the target', async () => {
    const { container, rerender } = render(<AnimatedNumber value={0} />)
    rerender(<AnimatedNumber value={1000} />)
    await waitFor(() => expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('1,000'), {
      timeout: 3000,
    })
  })
})
