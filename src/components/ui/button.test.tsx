import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button } from '@/components/ui/button'

describe('Button', () => {
  it('renders a type="button" button by default so it never submits forms by accident', () => {
    render(<Button>Start</Button>)
    expect(screen.getByRole('button', { name: 'Start' })).toHaveAttribute('type', 'button')
  })

  it('fires onClick on click and on keyboard activation', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Go</Button>)
    await user.click(screen.getByRole('button', { name: 'Go' }))
    screen.getByRole('button', { name: 'Go' }).focus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(3)
  })

  it('does not fire when disabled', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Go
      </Button>,
    )
    await user.click(screen.getByRole('button', { name: 'Go' }))
    expect(onClick).not.toHaveBeenCalled()
  })

  it('blocks interaction and sets aria-busy while loading', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Saving
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Saving' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('merges custom classes over variant classes', () => {
    render(<Button className="h-12">Tall</Button>)
    const button = screen.getByRole('button', { name: 'Tall' })
    expect(button).toHaveClass('h-12')
    expect(button).not.toHaveClass('h-10')
  })

  it('renders the child element when asChild is set', () => {
    render(
      <Button asChild>
        <a href="/leads">Leads</a>
      </Button>,
    )
    const link = screen.getByRole('link', { name: 'Leads' })
    expect(link).toHaveAttribute('href', '/leads')
    expect(link).toHaveAttribute('data-slot', 'button')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
