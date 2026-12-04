import { findNavItem, NAV_ITEMS, SECONDARY_NAV_ITEMS } from '@/app/navigation'
import { getPageComponent, registeredPageIds } from '@/app/routes'

describe('navigation', () => {
  it('lists the application modules in order (the eight specified pages plus Global Discovery)', () => {
    expect(NAV_ITEMS.map((item) => item.label)).toEqual([
      'Dashboard',
      'New Crawl',
      'Live Crawler',
      'Lead Explorer',
      'Global Discovery',
      'Extraction Rules',
      'Crawl History',
      'Export Center',
      'Settings',
    ])
  })

  it('uses unique ids and unique absolute paths', () => {
    const all = [...NAV_ITEMS, ...SECONDARY_NAV_ITEMS]
    expect(new Set(all.map((item) => item.id)).size).toBe(all.length)
    expect(new Set(all.map((item) => item.path)).size).toBe(all.length)
    for (const item of all) expect(item.path.startsWith('/')).toBe(true)
  })

  it('assigns every module to a build stage between 2 and 8', () => {
    for (const item of NAV_ITEMS) {
      expect(Number.isInteger(item.stage)).toBe(true)
      expect(item.stage).toBeGreaterThanOrEqual(2)
      expect(item.stage).toBeLessThanOrEqual(8)
    }
  })

  it('has a registered page for every navigation entry', () => {
    for (const item of [...NAV_ITEMS, ...SECONDARY_NAV_ITEMS]) {
      expect(registeredPageIds).toContain(item.id)
      expect(() => getPageComponent(item.id)).not.toThrow()
    }
    expect(() => getPageComponent('does-not-exist')).toThrow(/No page registered/)
  })

  it('finds items by pathname', () => {
    expect(findNavItem('/leads')?.label).toBe('Lead Explorer')
    expect(findNavItem('/design-system')?.label).toBe('Design system')
    expect(findNavItem('/nope')).toBeUndefined()
  })
})
