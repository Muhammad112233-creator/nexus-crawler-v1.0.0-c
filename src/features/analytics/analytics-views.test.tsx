import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RankedBars } from '@/features/analytics/ranked-bars'
import { SegmentedBar } from '@/features/analytics/segmented-bar'
import { WorldMap } from '@/features/analytics/world-map'

describe('RankedBars', () => {
  it('prints every number so nothing depends on bar length or colour', () => {
    render(<RankedBars rows={[{ label: 'Pakistan', count: 12 }, { label: 'Germany', count: 3 }]} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Pakistan')
    expect(rows[0]).toHaveTextContent('12')
    expect(rows[1]).toHaveTextContent('3')
    expect(rows[0]).toHaveAttribute('title', 'Pakistan: 12 leads (80%)')
  })
  it('says so when empty', () => {
    render(<RankedBars rows={[]} emptyText="Nothing yet." />)
    expect(screen.getByText('Nothing yet.')).toBeInTheDocument()
  })
})

describe('SegmentedBar', () => {
  it('lists every part with count and share, including parts of zero', () => {
    render(<SegmentedBar caption="Relevance of 4 leads" parts={[{ label: 'Relevant', count: 3, tone: 'success' }, { label: 'Not relevant', count: 1, tone: 'muted' }, { label: 'Excluded', count: 0, tone: 'danger' }]} />)
    expect(screen.getByRole('img', { name: 'Relevance of 4 leads' })).toBeInTheDocument()
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('75%')
    expect(items[2]).toHaveTextContent('0%')
  })
  it('does not draw a bar for no data', () => {
    render(<SegmentedBar caption="x" parts={[{ label: 'A', count: 0, tone: 'success' }]} />)
    expect(screen.getByText('No leads yet.')).toBeInTheDocument()
  })
})

describe('WorldMap', () => {
  it('labels every bubble and is honest about what a bubble means', () => {
    render(<WorldMap bubbles={[{ name: 'Pakistan', lat: 30.4, lon: 69.3, count: 5 }]} notPlaced={2} noCountry={1} />)
    expect(screen.getByRole('button', { name: 'Pakistan: 5 leads' })).toBeInTheDocument()
    expect(screen.getByText(/approximate country centres/)).toBeInTheDocument()
    expect(screen.getByText(/2 leads name a country this app does not recognise/)).toBeInTheDocument()
    expect(screen.getByText(/1 lead has no country/)).toBeInTheDocument()
  })
})
