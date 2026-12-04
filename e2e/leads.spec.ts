import { expect, test } from '@playwright/test'
import { crawlLocalSite, goTo, horizontalOverflow, leadRows, open, unexpected, watchProblems } from './helpers'

test.describe('lead management', () => {
  test('a crawl produces merged leads that match the Dashboard, with a detail dialog that returns focus', async ({ page }) => {
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    const count = (await leadRows(page).count()) - 1
    expect(count).toBeGreaterThanOrEqual(1)
    expect(count).toBeLessThanOrEqual(2)
    await expect(page.getByText(/Saved in this browser/)).toBeVisible()

    await goTo(page, '/', 'Dashboard')
    // The spoken value lives in a screen-reader-only span next to the animated one.
    await expect(page.getByRole('group', { name: 'Unique leads' }).locator('.sr-only')).toHaveText(String(count))

    await goTo(page, '/leads', 'Lead Explorer')
    const acme = page.getByRole('button', { name: 'Open details for Acme Realty' })
    await acme.focus()
    await acme.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Acme Realty' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('+924235550100')
    await expect(dialog).toContainText('Lahore')
    await expect(dialog).toContainText('not consent')
    expect(((await dialog.innerText()).match(/localhost:4400\//g) ?? []).length).toBeGreaterThanOrEqual(2)
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]')))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(acme).toBeFocused()
  })

  test('keywords re-score leads and, like the leads, survive a reload', async ({ page }) => {
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    await page.getByLabel('Primary keywords').fill('real estate\nrealty')
    await page.getByLabel('Default country calling code').fill('+92')
    await page.getByRole('button', { name: 'Save and re-score' }).click()
    await expect(page.getByText('Saved. All leads were re-scored.')).toBeVisible()
    await expect(page.getByRole('row', { name: /Acme Realty/ })).toContainText('Relevant')

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Lead Explorer' })).toBeVisible()
    await expect(page.getByText(/Saved in this browser/)).toBeVisible()
    await expect(page.getByLabel('Primary keywords')).toHaveValue(/realty/)
    await expect(page.getByRole('button', { name: 'Open details for Acme Realty' })).toHaveCount(1)
  })

  test('suppressing a lead keeps it out of later crawls until the entry is removed', async ({ page }) => {
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    await page.getByRole('checkbox', { name: 'Select Acme Realty' }).check()
    await page.getByRole('button', { name: /Suppress/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Suppress and delete' }).click()
    await expect(page.getByText(/Suppressed 1 lead/)).toBeVisible()
    const list = page.getByRole('list', { name: 'Suppressed values' })
    await expect(list).toContainText('info@acme.example')
    await expect(list).toContainText('+924235550100')

    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    await expect(page.getByRole('button', { name: 'Open details for Acme Realty' })).toHaveCount(0)
    await expect(page.locator('body')).toContainText(/[1-9]\d* skipped by the do-not-contact list/)

    while ((await page.getByRole('list', { name: 'Suppressed values' }).count()) > 0) {
      await page.getByRole('list', { name: 'Suppressed values' }).getByRole('button', { name: /^Remove / }).first().click()
    }
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    await expect(page.getByRole('button', { name: 'Open details for Acme Realty' })).toHaveCount(1)
  })

  test('delete all asks first, then empties the list', async ({ page }) => {
    const problems = watchProblems(page)
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    await page.getByRole('button', { name: /Delete all \d+ leads/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click()
    await expect(page.getByText('No leads yet')).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { thisNeverRuns?: unknown }).thisNeverRuns)).toBeUndefined()
    expect(unexpected(problems)).toEqual([])
  })

  test('mobile 390px: the table and the detail dialog fit the screen', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
    const page = await context.newPage()
    await crawlLocalSite(page)
    await goTo(page, '/leads', 'Lead Explorer')
    const button = page.getByRole('button', { name: 'Open details for Acme Realty' })
    await expect(button).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    await button.click()
    const dialog = page.getByRole('dialog', { name: 'Acme Realty' })
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(391)
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    await context.close()
  })

  test('the empty Lead Explorer says so and offers a crawl', async ({ page }) => {
    await open(page, '/leads', 'Lead Explorer')
    await expect(page.getByText('No leads yet')).toBeVisible()
  })
})
