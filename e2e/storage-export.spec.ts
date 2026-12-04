import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { crawlLocalSite, goTo, horizontalOverflow, leadRows, open, unexpected, watchProblems } from './helpers'

/** Counts the rows in the app's own IndexedDB tables, straight from the browser. */
async function tableCounts(page: Page): Promise<Record<string, number>> {
  return page.evaluate(
    () =>
      new Promise<Record<string, number>>((resolve, reject) => {
        const request = indexedDB.open('nexus-crawler')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const names = ['leads', 'history', 'suppressions']
          const tx = db.transaction(names)
          const counts = names.map((name) => tx.objectStore(name).count())
          tx.oncomplete = () => {
            db.close()
            resolve(Object.fromEntries(names.map((name, i) => [name, counts[i]!.result])))
          }
        }
      }),
  )
}

test.describe('saving, history, export and import', () => {
  test('a crawl is saved to IndexedDB and fully restored after a reload', async ({ page }) => {
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    const before = (await leadRows(page).count()) - 1
    await expect(page.getByText(/Last saved/)).toBeVisible()
    await expect(page.getByText(/Saved in this browser \(IndexedDB\)/)).toBeVisible()
    expect(await tableCounts(page)).toMatchObject({ leads: before, history: 1 })

    await page.reload()
    await expect(page.locator('h1').first()).toBeVisible()
    await goTo(page, '/leads', 'Lead Explorer')
    await expect(page.getByText(/Saved in this browser/)).toBeVisible()
    expect((await leadRows(page).count()) - 1).toBe(before)
    await goTo(page, '/history', 'Crawl History')
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(2)
    await goTo(page, '/', 'Dashboard')
    await expect(page.getByRole('group', { name: 'Unique leads' }).locator('.sr-only')).toHaveText(String(before))
  })

  test('CSV export: BOM, CRLF, one line per lead, formulas neutralised, allowed by the production CSP', async ({ page }) => {
    const problems = watchProblems(page)
    await crawlLocalSite(page)
    await goTo(page, '/export', 'Export Center')
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download CSV/ }).click()])
    expect(download.suggestedFilename()).toMatch(/^nexus-leads-\d{4}-\d{2}-\d{2}\.csv$/)
    const raw = readFileSync((await download.path())!)
    expect([raw[0], raw[1], raw[2]]).toEqual([0xef, 0xbb, 0xbf])
    const csv = raw.toString('utf8')
    expect(csv).toContain('\r\n')
    expect(csv).toContain("'+924235550100")
    for (const line of csv.slice(1).split('\r\n')) for (const cell of line.split(',')) expect(cell).not.toMatch(/^"?[=@]/)
    expect(unexpected(problems).filter((text) => /Content Security Policy|Refused/i.test(text))).toEqual([])
  })

  test('JSON export, full backup, delete, then restore from the backup', async ({ page }, testInfo) => {
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    const before = (await leadRows(page).count()) - 1

    await goTo(page, '/export', 'Export Center')
    await page.getByLabel('Format').selectOption('json')
    const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download JSON/ }).click()])
    const envelope = JSON.parse(readFileSync((await json.path())!, 'utf8'))
    expect(envelope).toMatchObject({ app: 'NEXUS CRAWLER', kind: 'leads', schemaVersion: 1 })
    expect(Array.isArray(envelope.leads)).toBe(true)

    const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download full backup/ }).click()])
    const backupFile = testInfo.outputPath('backup.json')
    await backup.saveAs(backupFile)
    const body = JSON.parse(readFileSync(backupFile, 'utf8'))
    expect(body.kind).toBe('backup')
    expect(body.history).toHaveLength(1)
    expect(body).toHaveProperty('keywords')
    expect(body).toHaveProperty('ruleSet')

    await goTo(page, '/settings', 'Settings')
    await page.getByRole('button', { name: /Delete leads and do-not-contact/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete leads' }).click()
    await expect(page.getByText('Leads and the do-not-contact list were deleted.')).toBeVisible()
    await page.reload()
    await expect(page.locator('h1').first()).toBeVisible()
    await goTo(page, '/leads', 'Lead Explorer')
    await expect(page.getByText('No leads yet')).toBeVisible()

    await goTo(page, '/export', 'Export Center')
    await page.getByLabel(/Restore from a JSON/).setInputFiles(backupFile)
    await expect(page.getByRole('group', { name: 'Import summary' })).toBeVisible()
    await page.getByRole('button', { name: 'Import', exact: true }).click()
    await expect(page.getByText(/Imported \d+ new lead/)).toBeVisible()
    await goTo(page, '/leads', 'Lead Explorer')
    expect((await leadRows(page).count()) - 1).toBe(before)
  })

  test('a file from another source is refused and nothing is staged', async ({ page }) => {
    await open(page, '/export', 'Export Center')
    await page.getByLabel(/Restore from a JSON/).setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"leads":[{"x":1}]}') })
    await expect(page.locator('p[role=status]', { hasText: /\S/ }).first()).toBeVisible()
    await expect(page.getByRole('group', { name: 'Import summary' })).toHaveCount(0)
  })

  test('a crawl left running is shown as interrupted, and a damaged saved row is skipped with a notice', async ({ page }) => {
    await open(page, '/history', 'Crawl History')
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open('nexus-crawler')
          request.onerror = () => reject(request.error)
          request.onsuccess = () => {
            const db = request.result
            const tx = db.transaction(['history', 'leads'], 'readwrite')
            tx.objectStore('history').put({ id: 'stuck-1', startedAt: Date.now() - 60_000, finishedAt: null, status: 'running', seedUrls: ['http://localhost:4400/'], additionalOrigins: [], settings: {}, stats: {}, leads: {}, log: [], authorizationBasis: 'owner', rulesName: 'Default' })
            tx.objectStore('leads').put({ id: 'broken', name: 12345, websites: 'javascript:alert(1)' })
            tx.oncomplete = () => {
              db.close()
              resolve()
            }
          }
        }),
    )
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Crawl History' })).toBeVisible()
    await expect(page.getByText(/Interrupted/i).first()).toBeVisible()
    await expect(page.getByText(/ended without finishing/)).toBeVisible()
    await expect(page.getByText(/damaged or from an incompatible version/)).toBeVisible()
  })

  test('Delete everything empties every table and removes saved settings, even rows the app had skipped', async ({ page }) => {
    await crawlLocalSite(page)
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open('nexus-crawler')
          request.onerror = () => reject(request.error)
          request.onsuccess = () => {
            const db = request.result
            const tx = db.transaction(['leads'], 'readwrite')
            tx.objectStore('leads').put({ id: 'broken', name: 12345 })
            tx.oncomplete = () => {
              db.close()
              resolve()
            }
          }
        }),
    )
    await page.reload()
    await goTo(page, '/settings', 'Settings')
    await page.getByRole('button', { name: 'Delete everything' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click()
    await expect(page.getByText('Everything was deleted.')).toBeVisible()
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('nexus:')))).toEqual([])
    expect(await tableCounts(page)).toEqual({ leads: 0, history: 0, suppressions: 0 })
  })

  test('with IndexedDB blocked the app says nothing is being saved and still works', async ({ browser }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true })
    })
    await open(page, '/leads', 'Lead Explorer')
    await expect(page.getByText('Nothing is being saved.')).toBeVisible()
    await expect(page.getByText(/lost when you close or reload/)).toBeVisible()
    await context.close()
  })

  for (const [route, heading] of [['/history', 'Crawl History'], ['/export', 'Export Center'], ['/settings', 'Settings']] as const) {
    test(`mobile 390px: no sideways scrolling on ${heading}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
      const page = await context.newPage()
      await open(page, route, heading)
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      await context.close()
    })
  }
})
