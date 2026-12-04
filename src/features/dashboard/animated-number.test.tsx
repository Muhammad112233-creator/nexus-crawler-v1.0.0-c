import { render, screen, waitFor } from '@testing-library/react'
import { AnimatedNumber } from '@/features/dashboard/animated-number'

// This file simulates an OS-level "reduce motion" preference.
// framer-motion reads the preference the first time a component asks for it.
beforeAll(() => {
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
})

describe('AnimatedNumber with reduced motion', () => {
  it('renders the initial value', () => {
    const { container } = render(<AnimatedNumber value={1234} />)
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('1,234')
  })

  it('jumps straight to a new value without counting through intermediate numbers', async () => {
    const { container, rerender } = render(<AnimatedNumber value={5} />)
    rerender(<AnimatedNumber value={1000} />)
    await waitFor(() => expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('1,000'))
  })

  it('exposes the final value to screen readers in a visually hidden node', () => {
    render(<AnimatedNumber value={42} />)
    expect(screen.getByText('42', { selector: '.sr-only' })).toBeInTheDocument()
  })

  it('applies a custom formatter', () => {
    const { container } = render(<AnimatedNumber value={0.5} format={(value) => `${(value * 100).toFixed(1)}%`} />)
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('50.0%')
    expect(screen.getByText('50.0%', { selector: '.sr-only' })).toBeInTheDocument()
  })
})
