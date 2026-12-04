import { expect, test } from '@playwright/test'
import { goTo, horizontalOverflow, open, unexpected, watchProblems } from './helpers'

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
]

test.describe('app shell', () => {
  test('every page is reachable from the sidebar, announces itself and logs no console problems', async ({ page }) => {
    const problems = watchProblems(page)
    await open(page, '/', 'Dashboard')
    const nav = page.getByRole('complementary')
    for (const [label] of PAGES.slice(1)) {
      await nav.getByRole('link', { name: label, exact: true }).click()
      await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible()
      await expect(page.getByRole('status').filter({ hasText: `Navigated to ${label}` })).toHaveCount(1)
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page')
    }
    expect(unexpected(problems)).toEqual([])
  })

  test('an unknown route shows a recoverable not-found page', async ({ page }) => {
    await page.goto('/#/no-such-page')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/not found/i)
    await page.getByRole('link', { name: /Dashboard/ }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  })

  test('the sidebar collapses to an icon rail, keeps names for screen readers and remembers the choice', async ({ page }) => {
    await open(page, '/', 'Dashboard')
    const aside = page.getByRole('complementary')
    await expect(aside).toHaveAttribute('data-collapsed', 'false')
    await aside.getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect(aside).toHaveAttribute('data-collapsed', 'true')
    await expect(aside.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
    await page.waitForFunction(() => (document.querySelector('aside') as HTMLElement).getBoundingClientRect().width < 100)
    await page.reload()
    await expect(page.getByRole('complementary')).toHaveAttribute('data-collapsed', 'true')
    await page.getByRole('complementary').getByRole('button', { name: 'Expand sidebar' }).click()
    await expect(page.getByRole('complementary')).toHaveAttribute('data-collapsed', 'false')
  })

  test('keyboard only: skip link jumps to the content, Tab reaches every navigation link in order', async ({ page }) => {
    await open(page, '/', 'Dashboard')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to main content' })
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('main')).toBeFocused()

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
    const reached: string[] = []
    await page.keyboard.press('Tab') // the skip link
    for (let i = 0; i < 16 && reached.length < PAGES.length; i++) {
      await page.keyboard.press('Tab')
      const text = await page.evaluate(() => {
        const el = document.activeElement
        return el && el.closest('aside') && el.tagName === 'A' ? (el.textContent ?? '').trim() : ''
      })
      if (text) reached.push(text)
    }
    expect(reached).toEqual(PAGES.map(([label]) => label))
  })

  test('production build carries the Content-Security-Policy and loads no remote resource on any page', async ({ page }) => {
    const outside: string[] = []
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') outside.push(request.url())
    })
    await open(page, '/', 'Dashboard')
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("form-action 'none'")
    expect(csp).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/)
    for (const [label, hash] of PAGES) await goTo(page, hash, label)
    expect(outside).toEqual([])
  })

  test('an inline script injected into the page is refused by the policy', async ({ page }) => {
    await open(page, '/', 'Dashboard')
    const ran = await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.__injected = true'
      document.head.appendChild(script)
      return (window as unknown as { __injected?: boolean }).__injected === true
    })
    expect(ran).toBe(false)
  })

  test('phone width: the menu drawer opens, traps focus, closes with Escape and returns focus', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
    const page = await context.newPage()
    await open(page, '/', 'Dashboard')
    const opener = page.getByRole('button', { name: 'Open navigation' })
    await opener.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), `Tab ${i + 1} left the drawer`).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()

    await opener.click()
    await dialog.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    await expect(dialog).toBeHidden()
    for (const [label, hash] of PAGES) {
      await goTo(page, hash, label)
      expect(await horizontalOverflow(page), `${label} overflows sideways at 390px`).toBeLessThanOrEqual(0)
    }
    await context.close()
  })

  test('tablet width 768px and wide 1920px render without sideways scrolling', async ({ browser }) => {
    for (const width of [768, 1920]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } })
      const page = await context.newPage()
      await open(page, '/', 'Dashboard')
      for (const [label, hash] of PAGES) {
        await goTo(page, hash, label)
        expect(await horizontalOverflow(page), `${label} overflows at ${width}px`).toBeLessThanOrEqual(0)
      }
      await context.close()
    }
  })
})
