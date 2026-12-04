import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { crawlLocalSite, goTo, horizontalOverflow, open, unexpected, watchProblems } from './helpers'

test.describe('extraction rules', () => {
  test('live preview finds contact details, runs no script, and refuses hostile HTML', async ({ page }) => {
    const problems = watchProblems(page)
    await open(page, '/extraction-rules', 'Extraction Rules')
    const values = page.getByLabel('Extracted values')
    await expect(values).toContainText('info@acme.example')
    await expect(values).toContainText('+924235550100')
    await expect(values).toContainText('linkedin')
    expect(await page.evaluate(() => (window as unknown as { thisNeverRuns?: unknown }).thisNeverRuns)).toBeUndefined()

    await page.getByRole('button', { name: /Add example rules/ }).click()
    await expect(page.getByText(/rule: Page heading as business name/)).toBeVisible()
    await expect(values).toContainText('12 Main Boulevard, Lahore')

    await page.getByRole('button', { name: /Add rule/ }).click()
    const editor = page.getByRole('listitem', { name: /Rule 4/ })
    await editor.getByLabel('CSS selector').fill('div[')
    await expect(editor.getByRole('alert')).toContainText('not a valid CSS selector')
    await editor.getByLabel('CSS selector').fill('title')
    await expect(editor).toContainText('1 matched, 1 accepted')
    await expect(editor).toContainText('Acme Realty | Contact')

    await page.getByLabel('Page HTML').fill(
      '<h1><img src=x onerror="window.__xss=1"></h1><a href="mailto:a@b.example">m</a><script>window.__xss=1</script><a class="site" href="javascript:window.__xss=1">x</a>',
    )
    await expect.poll(() => page.evaluate(() => [document.querySelectorAll('img').length, (window as unknown as { __xss?: unknown }).__xss ?? null])).toEqual([0, null])
    expect(problems).toEqual([])
  })

  test('rules survive a reload and round-trip through export and import; bad files are refused', async ({ page }, testInfo) => {
    await open(page, '/extraction-rules', 'Extraction Rules')
    await page.getByRole('button', { name: /Add example rules/ }).click()
    await page.getByRole('button', { name: /Add rule/ }).click()
    const count = await page.getByRole('listitem', { name: /Rule/ }).count()
    expect(count).toBeGreaterThan(0)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Extraction Rules' })).toBeVisible()
    await expect(page.getByRole('listitem', { name: /Rule/ })).toHaveCount(count)

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export/ }).click()])
    const file = testInfo.outputPath('rules.json')
    await download.saveAs(file)
    const text = readFileSync(file, 'utf8')
    expect(JSON.parse(text).rules).toHaveLength(count)
    expect(text).not.toContain('"id"')

    await page.getByLabel('Import a rule set JSON file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1,"rules":[{"target":"password","selector":"x"}]}') })
    await expect(page.locator('[role=status]', { hasText: /unknown target/ })).toHaveCount(1)

    await page.getByRole('button', { name: /Reset everything/ }).click()
    await expect(page.getByRole('listitem', { name: /Rule/ })).toHaveCount(0)
    await page.getByLabel('Import a rule set JSON file').setInputFiles(file)
    await expect(page.getByText(new RegExp(`Imported ${count} rule`))).toBeVisible()
    await expect(page.getByRole('listitem', { name: /Rule/ })).toHaveCount(count)
  })

  test('a crawl with no rules still finds contact details, with attribution and safe links', async ({ page }) => {
    const problems = watchProblems(page)
    await open(page, '/extraction-rules', 'Extraction Rules')
    await page.getByRole('button', { name: /Reset everything/ }).click()
    await crawlLocalSite(page)
    const table = page.getByRole('table', { name: /Candidate leads/ })
    await expect(table.getByRole('row')).toHaveCount(3)
    await expect(table).toContainText('info@acme.example')
    await expect(table).toContainText('+924235550100')
    await expect(table).toContainText('Lahore')
    await expect(table).toContainText('Found on http://localhost:4400/contact.html')
    const safe = await table.locator('a[target=_blank]').evaluateAll((links) => links.every((a) => /noopener/.test((a as HTMLAnchorElement).rel) && /^https:\/\//.test((a as HTMLAnchorElement).href)))
    expect(safe).toBe(true)
    await goTo(page, '/', 'Dashboard')
    await expect(page.getByRole('group', { name: 'Unique leads' }).locator('.sr-only')).toHaveText('1')
    expect(unexpected(problems)).toEqual([])
  })

  test('mobile 390px: no sideways scrolling', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
    const page = await context.newPage()
    await open(page, '/extraction-rules', 'Extraction Rules')
    await page.getByRole('button', { name: /Add example rules/ }).click()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    await context.close()
  })
})
