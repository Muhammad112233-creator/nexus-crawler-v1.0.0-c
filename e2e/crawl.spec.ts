import { expect, test } from '@playwright/test'
import { FIXTURE, FIXTURE_NO_CORS, horizontalOverflow, open, startCrawl, unexpected, watchProblems } from './helpers'

test.describe('crawler in a real browser', () => {
  test('crawls the fixture site: 13 pages fetched, the robots-disallowed page skipped, hostile script not run', async ({ page }) => {
    const problems = watchProblems(page)
    await startCrawl(page, { depth: '2', delay: '100' })
    await expect(page.getByText('Crawl completed.')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('group', { name: 'Fetched' })).toContainText('13')
    await expect(page.getByRole('group', { name: 'Skipped' })).toContainText('1')
    await expect(page.getByRole('group', { name: 'Failed' })).toContainText('0')
    await expect(page.getByRole('table', { name: /Pages handled/ }).getByRole('row')).toHaveCount(15)
    expect(await page.evaluate(() => (window as unknown as { __fixturePwned?: unknown }).__fixturePwned)).toBeUndefined()

    // The Dashboard mirrors the crawl.
    await open(page, '/', 'Dashboard')
    await expect(page.getByRole('group', { name: 'Pages processed' })).toContainText('13')

    // The only console message is the CSP refusing the hostile <base> tag, which is the protection working.
    expect(unexpected(problems)).toEqual([])
  })

  test('reports each failure mode honestly (redirect, JSON, 500, oversized, 404)', async ({ page }) => {
    await startCrawl(page, {
      seeds: ['__redirect', '__json', '__error', '__big', 'missing.html'].map((path) => `${FIXTURE}${path}`).join('\n'),
      depth: '0',
      retries: '1',
    })
    await expect(page.getByText('Crawl completed.')).toBeVisible({ timeout: 30_000 })
    const table = page.getByRole('table')
    await expect(table).toContainText('Redirect not followed')
    await expect(table).toContainText('Not HTML')
    await expect(table).toContainText('500 HTTP error')
    await expect(table).toContainText('Too large')
    await expect(table).toContainText('404 HTTP error')
  })

  test('a site without CORS headers is reported as blocked by the browser, and nothing is fetched', async ({ page }) => {
    await startCrawl(page, { seeds: FIXTURE_NO_CORS })
    await expect(page.getByText('Crawl completed.')).toBeVisible({ timeout: 30_000 })
    const log = page.getByRole('log', { name: 'Crawl log' })
    await expect(log).toContainText('could not be read')
    await expect(log).toContainText('CORS')
    await expect(page.getByRole('group', { name: 'Fetched' })).toContainText('0')
  })

  test('Stop cancels a slow request promptly and offers to continue', async ({ page }) => {
    await startCrawl(page, { seeds: `${FIXTURE}__slow`, depth: '0', timeout: '60' })
    const stop = page.getByRole('button', { name: /Stop/ })
    await expect(stop).toBeVisible()
    await page.waitForTimeout(500)
    const started = Date.now()
    await stop.click()
    await expect(page.getByRole('button', { name: /Continue crawl/ })).toBeVisible({ timeout: 4000 })
    expect(Date.now() - started).toBeLessThan(2000)
    await expect(page.getByText('Crawl status:', { exact: false }).first().locator('..')).toContainText('Stopped')
  })

  test('Pause really pauses, and Resume finishes the crawl', async ({ page }) => {
    await startCrawl(page, { depth: '2', delay: '400' })
    const fetched = page.getByRole('group', { name: 'Fetched' })
    await expect.poll(async () => Number(((await fetched.innerText()).match(/\d+/) ?? ['0'])[0]), { timeout: 20_000 }).toBeGreaterThanOrEqual(3)
    await page.getByRole('button', { name: /Pause/ }).click()
    await expect(page.getByRole('button', { name: /Resume/ })).toBeVisible()
    await page.waitForTimeout(1500)
    const before = await fetched.innerText()
    await page.waitForTimeout(1500)
    expect(await fetched.innerText()).toBe(before)
    await page.getByRole('button', { name: /Resume/ }).click()
    await expect(page.getByText('Crawl completed.')).toBeVisible({ timeout: 40_000 })
    await expect(fetched).toContainText('13')
  })

  test('New Crawl will not start without the permission confirmation', async ({ page }) => {
    await open(page, '/new-crawl', 'New Crawl')
    await page.getByRole('button', { name: 'Use the local test site' }).click()
    await page.getByRole('button', { name: /Start crawl/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'New Crawl' })).toBeVisible()
    await expect(page.getByRole('alert').first()).toBeVisible()
  })

  for (const [route, heading] of [['/new-crawl', 'New Crawl'], ['/live-crawler', 'Live Crawler']] as const) {
    test(`mobile 390px: no sideways scrolling on ${heading}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
      const page = await context.newPage()
      await open(page, route, heading)
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      await context.close()
    })
  }
})
