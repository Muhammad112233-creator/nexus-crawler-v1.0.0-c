import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { crawlLocalSite, goTo, horizontalOverflow, importFile, open, syntheticLeadsFile, unexpected, watchProblems } from './helpers'

test.describe('crawl network graph', () => {
  test('draws one node per page and a line per discovery, and shows the route back to the start', async ({ page }) => {
    const problems = watchProblems(page)
    await crawlLocalSite(page)
    await goTo(page, '/', 'Dashboard')
    const graph = page.getByRole('group', { name: /Crawl network with \d+ pages/ })
    await expect(graph).toBeVisible()
    const nodes = await graph.getByRole('button').count()
    expect(nodes).toBe(14) // 13 fetched + the robots-disallowed page
    expect(await graph.locator('line').count()).toBe(nodes - 1)
    const box = await graph.boundingBox()
    expect(box!.height).toBeGreaterThan(200)
    expect(Math.abs(box!.width - box!.height)).toBeLessThan(4)

    await graph.getByRole('button', { name: /team\/alice\.html/ }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText(/found from it/)).toBeVisible()
    await expect(page.locator('dd').filter({ hasText: '→' }).first()).toHaveText(/localhost:4400.*→.*team.*→.*alice/)
    await page.keyboard.press('Escape')
    expect(unexpected(problems)).toEqual([])
  })
})

test.describe('Global Discovery', () => {
  test('builds search links the person opens themselves, and is honest about each source', async ({ page }) => {
    await open(page, '/discovery', 'Global Discovery')
    await expect(page.getByRole('link', { name: 'Global Discovery' })).toBeVisible()
    await page.getByLabel('Primary keywords').fill('real estate\nrealty')
    await page.getByLabel('Negative keywords').fill('jobs')
    await page.getByLabel('Where').selectOption('country')
    await page.getByLabel('Country', { exact: true }).fill('Pakistan')
    await page.getByLabel('City (optional)').fill('Lahore')

    const google = page.getByRole('link', { name: 'Open Google: public web in a new tab' })
    expect(decodeURIComponent((await google.getAttribute('href'))!)).toContain('("real estate" OR realty) Lahore Pakistan -jobs')
    await expect(google).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(google).toHaveAttribute('target', '_blank')

    await page.getByRole('checkbox', { name: /LinkedIn/ }).check()
    const linkedin = page.getByRole('link', { name: /Open LinkedIn.* in a new tab/ })
    expect(decodeURIComponent((await linkedin.getAttribute('href'))!)).toContain('site:linkedin.com/company')

    const facebook = page.getByRole('list', { name: 'Source availability' }).getByRole('listitem').filter({ hasText: 'Facebook' })
    await expect(facebook).toContainText('Search link only')
    await expect(facebook).toContainText(/login/i)
    await expect(facebook).not.toContainText('Can be crawled')
  })

  test('the app makes no request to any search engine or social site while planning', async ({ page }) => {
    const outside: string[] = []
    page.on('request', (request) => {
      const host = new URL(request.url()).hostname
      if (host !== '127.0.0.1' && host !== 'localhost') outside.push(host)
    })
    await open(page, '/discovery', 'Global Discovery')
    await page.getByLabel('Primary keywords').fill('dentist')
    for (const name of [/Facebook/, /Instagram/, /LinkedIn/, /YouTube/, /TikTok/, /Reddit/]) await page.getByRole('checkbox', { name }).check()
    await expect(page.getByRole('link', { name: /Open .* in a new tab/ })).not.toHaveCount(0)
    await page.getByRole('button', { name: /Save this plan/ }).click()
    await page.getByRole('tab', { name: 'Results' }).click()
    await page.waitForTimeout(500)
    expect(outside).toEqual([])
  })

  test('URL import keeps only web addresses, never sends social ones to the crawler, and leaves the permission box unticked', async ({ page }) => {
    await open(page, '/discovery', 'Global Discovery')
    await page.getByRole('textbox', { name: 'Addresses', exact: true }).fill('https://acme.test/about\nhttps://www.facebook.com/acme\nftp://x.test/f javascript:alert(1)')
    await page.getByRole('button', { name: 'Find addresses' }).click()
    const found = page.locator('[aria-label="Addresses found"]')
    await expect(found).toContainText('1 address can go to New Crawl')
    await expect(found).toContainText('1 on social platforms')
    await expect(found).toContainText('1 were not web addresses')
    await page.getByRole('button', { name: /Send 1 to New Crawl/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'New Crawl' })).toBeVisible()
    await expect(page.getByLabel('Seed URLs (one per line)')).toHaveValue(/acme\.test/)
    await expect(page.getByLabel(/I confirm that I am authorized/)).not.toBeChecked()
  })

  test('results: world map, relevance bar, unknown countries reported, summary CSV, keyboard-selectable bubbles', async ({ page }) => {
    const problems = watchProblems(page)
    const countries = ['Pakistan', 'UK', 'Germany', 'Atlantis', null, 'Pakistan', 'United Kingdom', 'Pakistan']
    await importFile(page, syntheticLeadsFile(countries.map((country, i) => ({ country, industry: i % 2 ? 'Real estate' : 'Bakery' }))))
    await goTo(page, '/discovery', 'Global Discovery')
    await page.getByRole('tab', { name: 'Results' }).click()

    await expect(page.getByRole('img', { name: 'Relevance of 8 leads' })).toBeVisible()
    const map = page.getByRole('group', { name: /World map with \d+ countries marked/ })
    await expect(map.getByRole('button')).toHaveCount(3) // Pakistan, United Kingdom, Germany
    await expect(page.getByText(/names? a country this app does not recognise/)).toBeVisible()
    await expect(page.getByText(/1 lead has no country/)).toBeVisible()
    await expect(page.getByText('Atlantis')).toBeVisible() // the raw text still appears in the country table
    const mapBox = await map.boundingBox()
    expect(Math.abs(mapBox!.width / mapBox!.height - 2)).toBeLessThan(0.1)

    await map.getByRole('button', { name: /^Pakistan:/ }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: /Pakistan\s*·/ }).first()).toBeVisible()

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download these numbers/ }).click()])
    const raw = readFileSync((await download.path())!)
    expect([raw[0], raw[1], raw[2], raw[3]]).toEqual([0xef, 0xbb, 0xbf, 0x73]) // one BOM, then "s" of "section"
    expect(raw.toString('utf8')).toContain('country,United Kingdom,2')
    expect(unexpected(problems)).toEqual([])
  })

  test('saved plans survive a reload, can be reused and can be deleted', async ({ page }) => {
    await open(page, '/discovery', 'Global Discovery')
    await page.getByLabel('Primary keywords').fill('realty')
    await page.getByLabel('Where').selectOption('country')
    await page.getByLabel('Country', { exact: true }).fill('Pakistan')
    await page.getByLabel('City (optional)').fill('Lahore')
    await page.getByRole('button', { name: /Save this plan/ }).click()
    await expect(page.getByText(/Nothing was searched/)).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Global Discovery' })).toBeVisible()
    await page.getByRole('tab', { name: 'Saved plans' }).click()
    const plans = page.getByRole('list', { name: 'Saved search plans' })
    await expect(plans.getByRole('listitem')).toHaveCount(1)
    await expect(plans).toContainText('Lahore Pakistan')

    await page.getByRole('button', { name: /Reuse the plan/ }).click()
    await expect(page.getByLabel('Primary keywords')).toHaveValue('realty')

    await page.getByRole('tab', { name: 'Saved plans' }).click()
    await page.getByRole('button', { name: /^Delete all 1 plans?$/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete all' }).click()
    await expect(page.getByText('No saved search plans')).toBeVisible()
  })

  test('tabs move with the arrow keys, and reduced motion still renders everything', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await open(page, '/discovery', 'Global Discovery')
    await page.getByRole('tab', { name: 'Plan a search' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('tab', { name: 'Results', selected: true })).toBeFocused()
    await expect(page.getByText('No leads to analyse yet')).toBeVisible()
    await page.keyboard.press('End')
    await expect(page.getByRole('tab', { name: 'Saved plans', selected: true })).toBeFocused()
    await context.close()
  })

  test('mobile 390px: no sideways scrolling on the Dashboard or any Global Discovery tab', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
    const page = await context.newPage()
    await open(page, '/', 'Dashboard')
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    await open(page, '/discovery', 'Global Discovery')
    for (const tab of ['Plan a search', 'Results', 'Saved plans']) {
      await page.getByRole('tab', { name: tab }).click()
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    }
    await context.close()
  })
})
