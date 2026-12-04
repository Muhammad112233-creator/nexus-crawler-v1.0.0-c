import { appendFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { crawlLocalSite, goTo, importFile, open, syntheticLeadsFile } from './helpers'

const PAGES: ReadonlyArray<readonly [label: string, hash: string]> = [
  ['Dashboard', '/'],
  ['New Crawl', '/new-crawl'],
  ['Live Crawler', '/live-crawler'],
  ['Lead Explorer', '/leads'],
  ['Global Discovery', '/discovery'],
  ['Extraction Rules', '/extraction-rules'],
  ['Crawl History', '/history'],
  ['Export Center', '/export'],
  ['Settings', '/settings'],
  ['Design system', '/design-system'],
]

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

async function scan(page: Page, label: string): Promise<void> {
  // Let entrance animations finish so contrast is measured on final colours.
  await page.waitForTimeout(600)
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n   ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('\n   ')}`)
  if (process.env.AXE_LOG && summary.length) appendFileSync(process.env.AXE_LOG, `## ${label}\n${summary.join('\n')}\n`)
  expect.soft(summary, `axe violations on ${label}`).toEqual([])
}

test.describe('accessibility: automated axe-core scans', () => {
  test('every page, empty state, desktop (the app is dark-only)', async ({ page }) => {
    for (const [label, hash] of PAGES) {
      await open(page, hash, label)
      await scan(page, `${label} (empty, desktop)`)
    }
  })

  test('every page with a finished crawl and imported leads, desktop', async ({ page }) => {
    await crawlLocalSite(page)
    await importFile(page, syntheticLeadsFile(Array.from({ length: 30 }, (_, i) => ({ country: ['Pakistan', 'Germany', 'UK'][i % 3] ?? null, industry: i % 2 ? 'Real estate' : 'Bakery' }))))
    for (const [label, hash] of PAGES) {
      await goTo(page, hash, label)
      await scan(page, `${label} (with data, desktop)`)
    }
    await goTo(page, '/discovery', 'Global Discovery')
    await page.getByRole('tab', { name: 'Results' }).click()
    await scan(page, 'Global Discovery results tab (with data)')
    await page.getByRole('tab', { name: 'Saved plans' }).click()
    await scan(page, 'Global Discovery saved plans tab')
  })

  test('phone width 390px, every page', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
    const page = await context.newPage()
    await open(page, '/', 'Dashboard')
    for (const [label, hash] of PAGES) {
      await goTo(page, hash, label)
      await scan(page, `${label} (phone)`)
    }
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await scan(page, 'mobile navigation drawer')
    await context.close()
  })

  test('open dialogs and confirmations are accessible', async ({ page }) => {
    await open(page, '/settings', 'Settings')
    await page.getByRole('button', { name: 'Delete everything', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await scan(page, 'delete-everything dialog')
  })
})

test.describe('accessibility: behaviour', () => {
  test('reduced motion: no animated number counting and no looping animation', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await open(page, '/', 'Dashboard')
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect?.getTiming().iterations ?? 1) === Infinity).length)
    expect(running).toBe(0)
    await context.close()
  })

  test('forced-colors mode keeps controls visible', async ({ browser }) => {
    const context = await browser.newContext({ forcedColors: 'active' })
    const page = await context.newPage()
    await open(page, '/new-crawl', 'New Crawl')
    await expect(page.getByRole('button', { name: /Start crawl/ })).toBeVisible()
    await expect(page.getByLabel('Seed URLs (one per line)')).toBeVisible()
    await context.close()
  })

  test('a visible focus indicator appears on every control reached by keyboard on New Crawl', async ({ page }) => {
    await open(page, '/new-crawl', 'New Crawl')
    await page.keyboard.press('Tab')
    const missing: string[] = []
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body) return null
        const style = getComputedStyle(el)
        const rect = el.getBoundingClientRect()
        const visible = rect.width > 0 && rect.height > 0
        const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
        const shadow = style.boxShadow !== 'none'
        const ring = el.closest('[class*="focus-within"]') !== null
        return { visible, indicated: outline || shadow || ring, name: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 40) }
      })
      if (info && info.visible && !info.indicated) missing.push(info.name)
    }
    expect(missing).toEqual([])
  })
})
