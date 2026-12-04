import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against the PRODUCTION build (npm run build) served by `vite preview`,
 * and against the local fixture website (fixtures/server.mjs). No third-party website is ever used.
 *
 * Browser: by default Playwright's own Chromium (install once with `npx playwright install chromium`).
 * To use a browser you already have, set PLAYWRIGHT_CHROME_PATH to its executable, for example
 * PowerShell:  $env:PLAYWRIGHT_CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
 * Linux containers running as root also need PLAYWRIGHT_NO_SANDBOX=1.
 */
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH
const noSandbox = process.env.PLAYWRIGHT_NO_SANDBOX === '1'
const PORT = Number(process.env.E2E_PORT ?? 4173)

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  // The tests share one fixture server and check timing (pause, stop), so they run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      ...(noSandbox ? { args: ['--no-sandbox'] } : {}),
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: [
    {
      // Serves dist/. Run `npm run build` first (the npm script test:e2e does).
      command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: `http://127.0.0.1:${PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'node fixtures/server.mjs',
      url: 'http://127.0.0.1:4400/',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
})
