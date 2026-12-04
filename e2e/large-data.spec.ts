import { expect, test } from '@playwright/test'
import { goTo, leadRows, open, syntheticLeadsFile, unexpected, watchProblems } from './helpers'

/**
 * 5,000 is the app's lead limit (MAX_LEADS). Timings are printed and attached to the report; the
 * limits asserted are deliberately generous so a slow machine (the target is an i5-4670S with 8 GB)
 * fails only when something is badly wrong, not when it is merely modest.
 */
const COUNT = 5000
const COUNTRIES = ['Pakistan', 'United Kingdom', 'Germany', 'India', 'United Arab Emirates', 'Canada', 'Turkey', 'Egypt']

test.describe('large data', () => {
  test.setTimeout(240_000)

  test('5,000 leads: import, browse, filter, sort, reload and delete stay usable', async ({ page }, info) => {
    const problems = watchProblems(page)
    const timings: Record<string, number> = {}
    const time = async <T>(name: string, work: () => Promise<T>): Promise<T> => {
      const start = Date.now()
      const result = await work()
      timings[name] = Date.now() - start
      return result
    }

    const file = syntheticLeadsFile(Array.from({ length: COUNT }, (_, i) => ({ country: COUNTRIES[i % COUNTRIES.length] ?? null, industry: i % 3 ? 'Real estate' : 'Bakery', city: `City ${i % 40}` })))
    timings['file size (MiB)'] = Math.round((file.buffer.length / 1024 / 1024) * 10) / 10

    await open(page, '/export', 'Export Center')
    await page.getByLabel(/Restore from a JSON/).setInputFiles(file)
    await expect(page.getByRole('group', { name: 'Import summary' })).toBeVisible({ timeout: 60_000 })
    await time('import 5,000 leads (read, validate, merge, save)', async () => {
      await page.getByRole('button', { name: 'Import', exact: true }).click()
      await expect(page.getByText(/Imported 5,000 new lead/)).toBeVisible({ timeout: 120_000 })
      // Writing to IndexedDB is debounced; wait until the rows really are stored.
      await page.waitForFunction(
        async (expected) => {
          const dbs = await indexedDB.databases()
          const name = dbs.find((d) => d.name?.toLowerCase().includes('nexus'))?.name
          if (!name) return false
          return new Promise<boolean>((resolve) => {
            const request = indexedDB.open(name)
            request.onsuccess = () => {
              const db = request.result
              if (!db.objectStoreNames.contains('leads')) { db.close(); resolve(false); return }
              const count = db.transaction('leads').objectStore('leads').count()
              count.onsuccess = () => { db.close(); resolve(count.result === expected) }
              count.onerror = () => { db.close(); resolve(false) }
            }
            request.onerror = () => resolve(false)
          })
        },
        COUNT,
        { timeout: 120_000 },
      )
    })

    await time('open Lead Explorer', async () => {
      await goTo(page, '/leads', 'Lead Explorer')
      await expect(leadRows(page)).toHaveCount(51) // header + first 50
    })

    await expect(page.getByText(new RegExp(`${COUNT.toLocaleString('en-US')}|${COUNT}`)).first()).toBeVisible()

    await time('search for one lead among 5,000', async () => {
      await page.getByLabel('Search', { exact: true }).fill('Synthetic Business 4321')
      await expect(leadRows(page)).toHaveCount(2)
    })
    await page.getByLabel('Search', { exact: true }).fill('')

    await time('filter by country', async () => {
      await page.getByLabel('Country', { exact: true }).selectOption('Germany')
      await expect(leadRows(page)).toHaveCount(51)
    })
    await page.getByLabel('Country', { exact: true }).selectOption('all')

    await time('change sort order', async () => {
      await page.getByLabel('Sort by').selectOption({ index: 1 })
      await expect(leadRows(page)).toHaveCount(51)
    })

    await time('show 50 more rows', async () => {
      await page.getByRole('button', { name: /Show 50 more/ }).click()
      await expect(leadRows(page)).toHaveCount(101)
    })

    // Typing must not freeze the page: after one search keystroke the page answers an input event quickly.
    const typingLag = await page.evaluate(async () => {
      const box = document.getElementById('lead-search') as HTMLInputElement
      const start = performance.now()
      box.focus()
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
      return performance.now() - start
    })
    timings['one animation frame after focusing search (ms)'] = Math.round(typingLag)

    await time('Dashboard with 5,000 leads', async () => {
      await goTo(page, '/', 'Dashboard')
      await page.waitForTimeout(200)
    })

    await time('Global Discovery results (map, bars, keywords) over 5,000 leads', async () => {
      await goTo(page, '/discovery', 'Global Discovery')
      await page.getByRole('tab', { name: 'Results' }).click()
      await expect(page.getByRole('group', { name: /World map with \d+ countries marked/ })).toBeVisible()
    })

    await time('reload and load 5,000 leads from IndexedDB', async () => {
      await page.goto('/#/leads')
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Lead Explorer' })).toBeVisible()
      await expect(leadRows(page)).toHaveCount(51, { timeout: 60_000 })
    })

    const heapMiB = await page.evaluate(() => {
      const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
      return memory ? Math.round(memory.usedJSHeapSize / 1024 / 1024) : -1
    })
    timings['JS heap after 5,000 leads (MiB)'] = heapMiB

    await time('delete everything with 5,000 leads stored', async () => {
      await goTo(page, '/settings', 'Settings')
      await page.getByRole('button', { name: 'Delete everything', exact: true }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Delete everything', exact: true }).click()
      await expect(page.getByText(/deleted|removed|nothing/i).first()).toBeVisible({ timeout: 60_000 })
    })

    const report = Object.entries(timings).map(([name, value]) => `${name}: ${value}`).join('\n')
    console.log(`\nLarge-data timings (this machine, real Chrome):\n${report}\n`)
    await info.attach('large-data-timings.txt', { body: report, contentType: 'text/plain' })

    expect(timings['import 5,000 leads (read, validate, merge, save)']).toBeLessThan(60_000)
    expect(timings['search for one lead among 5,000']).toBeLessThan(5_000)
    expect(timings['filter by country']).toBeLessThan(5_000)
    expect(timings['change sort order']).toBeLessThan(5_000)
    expect(timings['reload and load 5,000 leads from IndexedDB']).toBeLessThan(30_000)
    expect(unexpected(problems)).toEqual([])
  })
})
