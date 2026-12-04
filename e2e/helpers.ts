import { expect, type Locator, type Page } from '@playwright/test'

/** The local fixture site. Port 4400 sends CORS headers; port 4401 does not. */
export const FIXTURE = 'http://localhost:4400/'
export const FIXTURE_NO_CORS = 'http://localhost:4401/'

/** The fixture's one hostile page contains <base href="https://evil.example/">; the CSP refusing it is expected. */
export const EXPECTED_CONSOLE = /base-uri|base URI to 'https:\/\/evil\.example\/'|violates the following Content Security Policy/

/** Collects console errors, warnings and uncaught page errors so a test can assert there were none. */
export function watchProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  return problems
}

export const unexpected = (problems: string[]): string[] => problems.filter((text) => !EXPECTED_CONSOLE.test(text))

/** Opens a page by its hash route and waits for its main heading. */
export async function open(page: Page, hash: string, heading: string): Promise<void> {
  await page.goto(`/#${hash}`)
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
}

/** Moves to another page without reloading, which keeps in-memory state. */
export async function goTo(page: Page, hash: string, heading: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, `#${hash}`)
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
}

export interface CrawlOptions {
  seeds?: string
  basis?: string
  depth?: string
  pages?: string
  delay?: string
  timeout?: string
  retries?: string
  size?: string
}

/** Fills New Crawl by hand and starts it. */
export async function startCrawl(page: Page, options: CrawlOptions = {}): Promise<void> {
  await open(page, '/new-crawl', 'New Crawl')
  await page.getByLabel('Seed URLs (one per line)').fill(options.seeds ?? FIXTURE)
  await page.getByLabel('On what basis may you crawl these sites?').selectOption(options.basis ?? 'owner')
  await page.getByLabel('Maximum depth').fill(options.depth ?? '1')
  await page.getByLabel('Maximum pages').fill(options.pages ?? '20')
  await page.getByLabel('Delay between requests (ms)').fill(options.delay ?? '0')
  await page.getByLabel('Request timeout (seconds)').fill(options.timeout ?? '5')
  await page.getByLabel('Retries').fill(options.retries ?? '0')
  await page.getByLabel('Maximum response size (MiB)').fill(options.size ?? '2')
  await page.getByLabel(/I confirm that I am authorized/).check()
  await page.getByRole('button', { name: /Start crawl/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Live Crawler' })).toBeVisible()
}

/** The quick path: the "Use the local test site" button, then start. Waits for the crawl to finish. */
export async function crawlLocalSite(page: Page): Promise<void> {
  await open(page, '/new-crawl', 'New Crawl')
  await page.getByRole('button', { name: 'Use the local test site' }).click()
  await page.getByLabel(/I confirm that I am authorized/).check()
  await page.getByRole('button', { name: /Start crawl/ }).click()
  await expect(page.getByText('Crawl completed.')).toBeVisible({ timeout: 30_000 })
}

export const leadRows = (page: Page): Locator => page.getByRole('table', { name: 'Collected leads' }).getByRole('row')

/** True when the page scrolls sideways (a layout bug on small screens). */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

export interface SyntheticLead {
  country?: string | null
  industry?: string | null
  city?: string | null
}

/** A JSON export (the format Export Center writes) holding made-up leads on made-up `.test` domains. */
export function syntheticLeadsFile(leads: SyntheticLead[], name = 'synthetic.json'): { name: string; mimeType: string; buffer: Buffer } {
  const now = Date.UTC(2026, 11, 1)
  const items = leads.map((lead, i) => ({
    id: `lead-syn-${i}`,
    name: `Synthetic Business ${i}${i % 2 ? ' Realty' : ''}`,
    website: `http://syn${i}.test/`,
    websiteInferred: false,
    emails: [`contact${i}@syn${i}.test`],
    phones: [],
    socials: [],
    country: lead.country ?? null,
    city: lead.city ?? null,
    industry: lead.industry ?? null,
    description: null,
    language: 'en',
    custom: {},
    sources: [{ url: `http://syn${i}.test/`, foundAt: now + i }],
    firstSeenAt: now + i,
    lastSeenAt: now + i,
    missing: ['phone'],
    quality: 60,
    relevance: { score: null, label: 'unscored', matched: [], excludedBy: [] },
    verification: 'unverified',
    review: 'new',
    notes: '',
    consentNote: '',
    possibleDuplicates: [],
  }))
  const envelope = { app: 'NEXUS CRAWLER', kind: 'leads', schemaVersion: 1, exportedAt: new Date(now).toISOString(), notice: 'Synthetic test data.', leads: items }
  return { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(envelope)) }
}

/** Imports a file on the Export Center and waits for the confirmation line. */
export async function importFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  await open(page, '/export', 'Export Center')
  await page.getByLabel(/Restore from a JSON/).setInputFiles(file)
  await expect(page.getByRole('group', { name: 'Import summary' })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/Imported \d+ new lead/)).toBeVisible({ timeout: 30_000 })
}
