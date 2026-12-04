# NEXUS CRAWLER

A frontend-only, browser-based crawler for **authorized** business lead research. There is no backend, no database server, no paid API and no proxy: crawling, parsing, storage, analytics and export all run in your browser.

> **Status: Stage 8 of 8 complete. All planned stages are built and tested (see "Verification record (Stage 8)" for exactly what was and was not checked).**
> 753 unit tests and 52 Playwright end-to-end tests pass against the production build. It has **not** been run natively on Windows, and the GitHub Actions workflows have not been run on GitHub.

## Roadmap

| Stage | Scope                                                                                    | Status |
| ----- | ---------------------------------------------------------------------------------------- | ------ |
| 1     | Project foundation and design system                                                     | Done   |
| 2     | Dashboard and navigation (HashRouter, sidebar, 8 pages)                                  | Done   |
| 3     | Crawler engine (queue, BFS, robots.txt, cancellation), New Crawl and Live Crawler pages  | Done   |
| 4     | Extraction engine (CSS-selector rules, built-in extractors, live preview)                | Done   |
| 5     | Lead management, deduplication, scoring, keyword relevance, suppression                  | Done   |
| 6     | IndexedDB (Dexie), crawl history, CSV/JSON export, backup and import                     | Done   |
| 7     | Analytics, charts, network graph, global discovery dashboard                             | Done   |
| 8     | Playwright end-to-end tests, accessibility scans, large-data test, production deployment | Done   |

The global keyword-driven discovery requirement (search-provider links, public-web and social source modules with honest availability status) is built on top of Stages 3 to 7.

## Stack (all versions pinned in `package.json`)

React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4, Radix UI primitives (shadcn/ui style components), Framer Motion, Zustand, React Router, Dexie, Recharts, Lucide, Vitest, Playwright.

## Requirements

- **Node.js 20.19+ or 22.12+** (check with `node -v`). Install the LTS from <https://nodejs.org>.
- npm 10+ (ships with Node).
- VS Code (recommended).
- Only for the end-to-end tests: a Chromium browser for Playwright (one-time `npx playwright install chromium`, about 150 MB), or an installed Google Chrome (see "End-to-end tests" below).

## Windows quick start (VS Code)

1. Unzip the project, for example to `C:\dev\nexus-crawler`. Avoid paths inside OneDrive or with very long names.
2. Open the folder in VS Code: **File > Open Folder**. Accept the recommended extensions prompt (Tailwind CSS IntelliSense, Prettier, EditorConfig, Vitest, Playwright).
3. Open the integrated terminal with **Ctrl+`** and run:

   ```powershell
   npm install
   npm run dev
   ```

4. Open the URL Vite prints (normally <http://localhost:5173>). Edits hot-reload.

### Scripts

| Command               | What it does                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Vite dev server with hot reload                                                                                            |
| `npm run typecheck`   | TypeScript project check (`tsc -b`)                                                                                        |
| `npm test`            | Run all Vitest tests once                                                                                                  |
| `npm run test:watch`  | Vitest in watch mode                                                                                                       |
| `npm run build`       | Typecheck, then build static files into `dist/`                                                                            |
| `npm run preview`     | Serve `dist/` locally to test the production build                                                                         |
| `npm run audit:deps`  | Fail on high or critical dependency vulnerabilities                                                                        |
| `npm run test:e2e`    | Build, then run the Playwright end-to-end tests in Chromium (starts the preview server and the local test websites itself) |
| `npm run test:e2e:ui` | Playwright's interactive test runner (needs a fresh `npm run build` first)                                                 |
| `npm run fixtures`    | Start the local test website on ports 4400 (with CORS) and 4401 (without)                                                  |

## What Stage 8 adds

### End-to-end tests (Playwright, real Chrome, production build)

52 tests in `e2e/`, run against the **production build** (`vite preview`, so the real Content-Security-Policy is in force) and the local fixture websites on ports 4400 (sends CORS headers) and 4401 (does not). They never touch any third-party website.

| File                     | What it proves                                                                                                                                                                                                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crawl.spec.ts`          | A 13-page crawl, the robots-disallowed page skipped, a hostile page's script never runs, each failure mode reported honestly, a no-CORS site reported as blocked, Stop and Pause really work, the permission box is required                                                 |
| `extraction.spec.ts`     | Live preview, hostile HTML refused, rules survive reload and export/import, a crawl with no rules still finds contacts                                                                                                                                                       |
| `leads.spec.ts`          | Merged leads match the Dashboard, detail dialog returns focus, keywords re-score, suppression, delete-all                                                                                                                                                                    |
| `storage-export.spec.ts` | Real IndexedDB survives reload, CSV (BOM, CRLF, formula protection) works under the CSP, backup, delete, restore, foreign files refused, interrupted crawls and damaged rows handled, "Delete everything" really empties every table, IndexedDB blocked is reported honestly |
| `discovery.spec.ts`      | Network graph, search links, honest source labels, no request ever sent to a search engine or social site, URL import, world map, saved plans                                                                                                                                |
| `shell.spec.ts`          | All 9 pages reachable, announced, keyboard order, skip link, CSP present, injected inline script refused, phone drawer, no sideways scrolling at 390, 768 and 1920 px                                                                                                        |
| `accessibility.spec.ts`  | axe-core (WCAG 2.0/2.1/2.2 A and AA plus best practices) on every page with and without data, at desktop and phone width, plus an open dialog; reduced motion; forced colours; visible focus                                                                                 |
| `large-data.spec.ts`     | 5,000 leads (the app's limit): import, browse, search, filter, sort, reload, delete                                                                                                                                                                                          |

**Running them.**

```powershell
npx playwright install chromium   # once
npm run test:e2e
```

If you cannot download Playwright's browser, point it at an installed Chrome or Edge instead:

```powershell
$env:PLAYWRIGHT_CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:e2e
```

(`PLAYWRIGHT_NO_SANDBOX=1` is only needed inside containers.) A failed test leaves a screenshot and a trace in `test-results/`; open a trace with `npx playwright show-trace <file>`.

### Real problems the end-to-end and accessibility tests found (and fixed)

- **Keyboard focus was lost on phones**: closing the menu drawer with Escape sent focus to the page body instead of back to the menu button. Fixed in `mobile-nav.tsx`. A deliberate re-break of the fix made the test fail, and restoring it made it pass.
- **Heading levels jumped from 1 to 3** on every page (card titles were level 3). Card titles are now level 2.
- **The crawl log and Dashboard activity feed** put `role="log"` on a list (invalid ARIA, list items no longer inside a list) and the scrollable log could not be reached by keyboard. The log is now a focusable wrapper around a plain list.
- **Live Crawler social links** were shorter than the 24 px minimum target size.
- **Crawl History "Reuse"** button: its accessible name did not contain its visible text. Renamed.
- **Global Discovery results** used level-4 headings directly under level-2.

### Performance with 5,000 leads (measured, not estimated)

Measured in real Chrome in a Linux container, **not** on an i5-4670S, so expect your PC to be slower. The test only fails if something is badly wrong (for example, import over 60 s), not if your PC is merely modest.

| Action                                                                       | Measured        |
| ---------------------------------------------------------------------------- | --------------- |
| Import a 2.9 MiB export of 5,000 leads (validate, merge, saved to IndexedDB) | 0.23 s          |
| Open Lead Explorer (first 50 rows)                                           | 0.49 s          |
| Search one lead among 5,000                                                  | 0.18 s          |
| Filter by country / change sort                                              | 0.12 s / 0.09 s |
| Dashboard / Global Discovery results with 5,000 leads                        | 0.62 s / 0.36 s |
| Reload and load 5,000 leads back from IndexedDB                              | 0.85 s          |
| JavaScript heap with 5,000 leads                                             | 43 MiB          |

### Deployment

**What is deployed:** the contents of `dist/`, a fully static site. There is no server code.

**GitHub Pages (free, recommended for you)**

1. Create a repository (for example `nexus-crawler`) under your account and push this project to its `main` branch.
2. In the repository: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
3. Push to `main`. `.github/workflows/deploy-pages.yml` installs, type-checks, runs the unit tests and the dependency audit, builds, and publishes. The site appears at `https://<your-username>.github.io/<repository>/`.
4. `.github/workflows/ci.yml` also runs the Playwright tests (it installs its own Chromium) on every push and pull request.

The build uses a relative base (`./`) and hash URLs, so the sub-path needs no configuration and refreshing any page works.

**Cloudflare Pages (free)**: connect the repository, build command `npm run build`, output directory `dist`, Node 22. `public/_headers` is copied into `dist/` and Cloudflare applies it.

**Security headers.** The Content-Security-Policy is always present as a `<meta>` tag in the built `index.html`. **GitHub Pages cannot send custom HTTP headers**, so there the page has the meta-tag policy only: it cannot set `frame-ancestors`, `X-Frame-Options`, `X-Content-Type-Options` or `Permissions-Policy`. On Cloudflare Pages (or Netlify) `public/_headers` adds those, including `frame-ancestors 'none'`. A unit test fails if the header policy and the meta policy ever differ.

**Workflows are untested.** The workflow files are valid YAML and use only commands that were run locally (`npm ci`, `typecheck`, `test`, `build`, `audit:deps`, `playwright test`), but they have never run on GitHub. If one fails, read its log; the usual causes are Pages not set to "GitHub Actions" in step 2, or an action version that GitHub has since retired.

### Security review (Stage 8)

- No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function` or `dangerouslySetInnerHTML` anywhere in the source. Fetched HTML is only parsed with `DOMParser` and read as data.
- Every crawl request is sent with `credentials: 'omit'` and `redirect: 'manual'`; redirects are reported, never followed.
- Every external link opens with `rel="noopener noreferrer nofollow"`, and the app itself requests only its own files and the sites you chose to crawl.
- The built page refuses injected inline scripts (tested).
- All dependencies are pinned exactly; `npm audit` reports 0 vulnerabilities, including development tools.
- **Important limit.** Checking a URL in the browser cannot prove it is safe. A page can point to an address on your own network, and a hostname can resolve to a private address (DNS rebinding); a browser app cannot see DNS results before it connects. The browser's own rules (CORS, no credentials, no redirects, the CSP) and your own choice of what to crawl are the real protection. Only crawl what you are authorized to crawl.

## What Stage 7 adds

A real **crawl network graph** on the Dashboard and a new **Global Discovery** page (ninth sidebar entry; the eight specified pages are unchanged).

### Crawl network graph (Dashboard)

- Every page the crawler requested is a node. A line joins a page to the page it was **first found on** (the crawler now records this). It is a discovery tree, not every link between pages, and the card says so.
- Shape and colour both carry the result: circle = fetched, square = failed, diamond = not fetched (robots.txt or redirect).
- Select a page with the mouse, touch, or keyboard (Tab, Enter, Escape) to see its address, title, result, depth and the route back to the start page. Zoom in/out/reset buttons are provided.
- At most 120 pages are drawn (the shallowest ones); the card shows the real total. The layout is deterministic, so nodes do not jump as a crawl grows.

### Global Discovery (three tabs)

**Plan a search.** Primary, secondary, exact and negative keywords; worldwide, country/city or region; language; category; which sources to use; and page, depth and pause limits.

What it really does, and what it does not:

- It builds **search links** (Google, Bing, DuckDuckGo, and `site:` searches for Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Pinterest and Reddit) that **you** open in a new tab. The app never fetches those pages. Keywords are stripped of search operators so they cannot change the query.
- Every source has a plain-language status: _Can be crawled, with limits_ (your own authorized sites and directories you supply; the browser still blocks sites without CORS headers and robots.txt is still obeyed), _You supply the data_ (URL lists), or _Search link only_ (search engines and all social platforms). Social platforms are never offered as crawlable: they need a login, forbid automated collection, send no CORS headers, and their official APIs need approved apps or payment, which this app does not use. YouTube's API needs your own key and is not used.
- **Bring your own addresses:** paste text or load a `.txt`, `.csv` or `.json` file. The app extracts valid `http(s)` addresses (no credentials), separates social-platform addresses (kept for you to open yourself) and sends the rest to New Crawl with your depth, page and pause limits. The permission confirmation is never carried over.
- A saved **plan** records what you intended to look for. Nothing in the app says a source was "searched".
- "Use these keywords for scoring" copies the keywords to Lead Explorer, which re-scores every lead.

**Results.** Computed only from the leads in this browser:

- totals, contact coverage and live crawl progress;
- relevant / possibly relevant / not relevant / excluded / not scored, and verified (by you) / format-checked / unverified;
- an interactive **world map**, ranked bars by country, city, industry, source site and social profiles listed on pages, and keyword analytics (leads matched per keyword, and leads excluded by each negative keyword);
- a CSV of these numbers (same formula protection and BOM as every export).

Map limits: bubbles sit at **approximate country centres** and are sized by lead count. The land is a simplified outline, not borders. Country names are matched against 127 countries with common aliases and two-letter codes ("UK" and "United Kingdom" merge). The list is not complete: a country that is not recognised is reported as "not placed" instead of being guessed. Leads without a country are counted separately.

**Saved plans.** Up to 50, in `localStorage`, re-validated on load, reusable and deletable one by one or all at once. "Delete everything" in Settings removes them too.

### Animations

Bars grow in, panels fade up and map bubbles appear in a short stagger. With the operating system's "reduce motion" setting on, none of this plays and everything renders at once.

### Limits you should know about

- There is **no automatic search of Google or any social network**, and none is possible from a browser app at zero cost without breaking those sites' terms. That is by design, and the page says so.
- A lead's "platform" is where the page the crawler fetched lives. Because social platforms cannot be crawled, almost every lead is a "Web page". The social profiles a page _links to_ are counted separately.
- The map and the country table depend on the country text the pages state. Many pages state none.
- Browser-side checks do not provide complete protection against private-network access or DNS rebinding; this has not changed since Stage 3.

## What Stage 6 adds

Leads, the do-not-contact list and crawl history are now saved in your browser's **IndexedDB** and survive a reload. There are real **Crawl History**, **Export Center** and **Settings** pages.

### How saving works

- The in-memory stores stay the working copy. A change is written about a quarter of a second later, only for the rows that changed, and again when the tab is hidden or closed.
- On start-up everything stored is **validated as untrusted input**: unsafe URLs are dropped, enums clamped, scores recomputed. A row that cannot be read is skipped and counted, and a notice says so.
- A crawl that was running when the tab closed is marked **interrupted**.
- If IndexedDB is blocked or full (some private windows, blocked site data), the app keeps working from memory and a notice on Lead Explorer, History, Export Center and Settings says plainly that nothing is being saved. A failed save shows "Your latest changes could not be saved" with a retry button.
- Keywords, extraction rules, the New Crawl form (it remembers your last values) and the sidebar setting stay in `localStorage`, as before.

### Crawl History

Each crawl is recorded with its settings, authorization basis, statistics, lead counts and a capped log (200 lines, 200 crawls kept). **Reuse** refills the New Crawl form; the permission confirmation is never carried over and must be ticked again. Authorization notes are not stored in history.

### Export Center

- **Leads as CSV or JSON**, for all, not-rejected, approved, relevant or complete leads, with a preview and a count.
- **CSV** is UTF-8 with a byte order mark (so Urdu and accented text open correctly in Excel) and CRLF line endings. Control characters are removed and any cell starting with `=`, `+`, `-` or `@` (also after leading spaces) gets a leading apostrophe, so a spreadsheet cannot run it as a formula. Phone numbers that start with `+` therefore show an apostrophe. That is deliberate.
- **JSON** carries an envelope (`app`, `kind`, `schemaVersion`, `exportedAt`, a notice) and every field.
- **Full backup** adds the do-not-contact list, history, keywords and extraction rules.
- **Import** accepts only JSON made by this app, up to 25 MB. Every entry is validated, a summary is shown first, and nothing changes until you press Import. Do-not-contact entries are applied first, so matching leads are skipped. Duplicates merge with what you have; nothing is overwritten. Keywords and rules are replaced only if you tick the box. CSV cannot be imported.
- Exports repeat that public contact details are not consent to send marketing.

### Settings, your data

Counts, a storage estimate from the browser, a request that the browser keep the data (it may say no), and three delete buttons (history, leads plus do-not-contact list, everything), each behind a confirmation. Deleting empties the IndexedDB tables completely, including rows the app had skipped as damaged. Deletion is refused while a crawl is running.

### Limits you should know about

- **Several tabs:** two tabs open at once each hold their own working copy, and the last one to save wins. Use one tab.
- Browser storage can be cleared by the browser or by you. Download a backup if the data matters; "Ask the browser to keep my data" lowers that risk but is not a guarantee.
- Exports are files on your computer. This app cannot control what happens to them afterwards, so handle them under the privacy rules that apply to you.
- The **global discovery** requirement (search-provider links, social and directory source modules with availability status, the world map, keyword analytics) and the **network graph** are **not built yet**; they land in Stage 7. Nothing in the app claims a source was searched.

### Bugs found while testing

- Real-Chrome testing showed that "Delete everything" left behind saved rows the app had skipped as damaged, because deletion only removed rows it knew about. It now clears the tables outright, with a regression test.
- Validation rewrote `https://acme.test` to `https://acme.test/`; a bare origin is now kept as typed.
- Merging history on import did not drop duplicates inside the imported file; fixed.
- Two older checks asserted that leads vanish on reload; they now assert the opposite.

## What Stage 5 adds

Pages with the same contact details are now merged into **leads**, which you can review, score, suppress and delete in **Lead Explorer**.

**Lead Explorer page** – a searchable, filterable, sortable table (review status, verification, relevance, completeness, missing field, country, possible duplicates), bulk actions (mark reviewed, approve, reject, verified by me, merge, suppress, delete), a detail dialog for each lead (every value, every source page with its time, notes, consent evidence, possible duplicates), a keyword and phone-format panel, and the do-not-contact list. Delete, suppress and delete-all always ask first.

### How duplicates are found

Two records become one lead when they share a strong key: an **email**, a **phone number**, a **social profile**, a **website the page declared**, or the **same source page**. The lead keeps every source page, so attribution is never lost. Fields are united (existing values win, gaps are filled); your own decisions (review, verification, notes) are never overwritten by a merge.

Safeguards against merging the wrong things (each has tests):

- **A website the page merely sits on is not a key.** On a directory site every listing would otherwise merge into one.
- **Placeholder emails** (`info@example.com` and similar) are never a key.
- **Different names do not merge.** If two leads share a phone but their names clearly differ (less than 60% of the shorter name's words in common, ignoring "Ltd", "LLC" and similar), both are kept and flagged _Possible duplicate_, for example two businesses behind one switchboard. You can merge them yourself.
- **One number written several ways matches itself** when you set a default country calling code: `+92 42 3555 0100`, `0092 42 3555 0100` and `042 3555 0100` become one number for code `92`. Without a code, a number written without `+` only matches other local-style numbers.

### Scores, and what they do not mean

- **Completeness (0 to 100)** – how much useful contact data is present (name 20, email 20, phone 15, website 15, social 10, country 5, city 5, industry 5, description 5). It says nothing about whether the data is correct.
- **Relevance (0 to 100)** – from your keywords. A primary keyword match gives 50 (+10 each extra, up to 20 more), an exact phrase 20 (up to 40), a secondary keyword 10 (up to 30). 50 or more is _Relevant_; any negative keyword makes the lead _Excluded_. Matching is by whole words, ignores accents and simple plurals, and works for any script. Keywords only score leads; they never change what is crawled.
- **Verification is deliberately modest.** _Format-checked only_ means an email or number passed a syntax check. No email is sent and no number is called, so it can still be wrong. _Verified by you_ is something only you can set.
- **Consent.** Public contact details are never treated as consent. Every lead starts with empty "Consent evidence"; write evidence there only if you have it.

### Suppression, deletion

_Suppress_ deletes a lead and remembers its emails, phone numbers, social profiles and declared-website domain on the do-not-contact list, so later crawls skip them. You can also add an email, phone, domain or profile by hand; matching leads are removed at once. An inferred website (only the page's own address) is never suppressed, because it could be a whole directory. Deleting without suppressing means a later crawl can collect the lead again, and the confirmation says so.

### Limits you should know about

- _(Stage 5 note, superseded by Stage 6:)_ leads were kept in memory only; they are now saved in IndexedDB.
- Keywords and the calling code are saved in `localStorage`. Changing the calling code affects leads found afterwards, not ones already collected.
- At most 5,000 leads and 5,000 suppressions are kept; extra leads are dropped and counted in the status line.
- Duplicate matching uses exact keys plus a name check. It will not recognise the same business under two unrelated names and no shared contact detail.
- The **global discovery** requirement (search-provider links, social and directory source modules with availability status, the world map and keyword analytics) is **not built yet**; it lands in Stage 7. Nothing in the app claims a source was searched.

### Bugs found while testing

- **`0092…` numbers did not match `+92…`.** The phone canonicaliser stripped the leading zeros and doubled the country code; fixed with a regression test.
- **Feedback vanished when the last lead was removed.** The status message lived inside the list card, which disappears when the list becomes empty, so "Suppressed 1 lead" was never shown. It now lives outside the card (found in real Chrome, then covered by a unit test).
- **Focus was lost when a dialog closed.** Radix returns focus only to a `Trigger`, and these dialogs are controlled, so keyboard users landed on the page top. The dialog now remembers the opener and returns focus to it.
- **The Dashboard chart said "No lead data yet" with exactly one lead** (a chart needs two samples). A baseline sample is now recorded when a crawl starts.

## What Stage 4 adds

Every page the crawler fetches is now read for lead details. Extraction runs on the same inert `DOMParser` document the crawler already built, so nothing is fetched again and nothing is executed.

**Extraction Rules page** – five built-in extractors you can switch on and off, your own CSS-selector rules (field, selector, read text or an attribute, read one or every match, clean-up), selector checking with plain-language errors, a **live preview** on pasted page HTML that shows every value _and where it came from_, reordering, undo for deletes, and JSON import/export. Rules are saved in `localStorage` and re-validated whenever they are loaded.

**Live Crawler page** – a _Candidate leads_ table under the statistics (name, contact details with their source, social links, place, and which fields are missing). The Dashboard's lead counter and chart are fed from the same records.

### What gets extracted, and from where

| Field                                | Sources, in order of trust                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------ |
| Name                                 | your rule, then JSON-LD `name`, then `og:site_name`, then the first part of the page title |
| Website                              | your rule, then JSON-LD `url`, then the page's own origin                                  |
| Email                                | your rules, JSON-LD, `mailto:` links, then addresses in the visible text                   |
| Phone                                | your rules, JSON-LD, `tel:` links, then numbers in the visible text                        |
| Social                               | your rules, public-profile links on the page, JSON-LD `sameAs`                             |
| Country, city, industry, description | your rule, then JSON-LD (address, business type, description), then the meta description   |
| Custom columns                       | any number of your own rules                                                               |

Every value keeps its **provenance** (`rule`, `mailto`, `tel`, `text`, `json-ld`, `meta`, `link`, `page-url`) and every record keeps its **source URL and time**, so each lead can be traced back to a page.

A page becomes a _candidate lead_ only if it has an email, phone, social profile, structured business data, or a value from one of your own rules. A page title alone does not.

### Safety decisions

- **Values are validated, not trusted.** Emails and phones are normalised and rejected if implausible (image names like `logo@2x.png`, placeholder domains like `example.com`, dates and long ids that look like phone numbers). Website and social values must be `http(s)` without credentials, so `javascript:` and `data:` URLs are dropped. Control and bidi-override characters are stripped. Lengths and counts are capped.
- **Script and style text is never read** as page text, and JSON-LD is parsed as data (`JSON.parse`), never run. Size, depth and node limits stop hostile structured data from costing time.
- **People are not profiled.** JSON-LD entries of type `Person` are ignored; only organisations and businesses are read.
- **Scanning is linear-time.** Email and phone finding use bounded scans instead of large regular expressions; tests feed them pathological input.
- **Output is plain data.** Records contain only strings; the UI renders them as text (never as HTML), and external links get `rel="noopener noreferrer nofollow"`.
- **Rules are fixed for the duration of a crawl**, so editing them mid-crawl cannot change results half way. A rule that errors never stops the crawl.
- **Exports are protected in advance:** `neutralizeFormula()` (prefixes `= + - @ tab CR` with an apostrophe) is implemented and tested now and will be applied by the Stage 6 CSV/XLSX exports. Public contact details are not consent to be marketed to; the UI says so where leads are shown.

### Limits you should know about

- The preview works on **pasted HTML**, not on a live URL, because loading a live URL goes through the crawler's authorization workflow. To test a real page, copy its source (right-click, _View page source_).
- The page text is what the HTML contains. Content added later by JavaScript is **not** there, because pages are never rendered. Many modern sites need that, so extraction can find less than you see in a browser.
- Email addresses obfuscated on purpose (`name [at] site [dot] com`, images, scripts) are not decoded.
- Phone numbers are normalised to digits (with `+` when an international prefix is present). Stage 5 matches the same number written with and without its country code (see above).
- In Stage 4 the dashboard's "Unique leads" was a preliminary count; since Stage 5 it is the number of merged leads. Since Stage 6 leads are stored in IndexedDB.

### Bugs found while testing

- **Two numbers merged into one phone number.** The real-site fixture crawl produced `+92423555010012`: the text `+92 42 3555 0100` was followed by the street number `12` in the next element, and my scanner joined them. Text from different elements is now separated by newlines and the phone pattern no longer spans them (regression tests added).
- **`%` in email addresses.** Broken URL-encoding in a `mailto:` produced a bogus address; `%` is no longer accepted in the local part.
- A badly wrapped source label in the leads table ("mailto lin k") was fixed after the screenshot check.

## What Stage 3 adds

The crawler itself, and the two pages that drive it. Everything runs in the browser; the only network traffic is `GET` requests to the sites you list.

**New Crawl page** – seed URLs, extra allowed origins, limits (depth, pages, delay, timeout, response size, parallelism, retries), a required authorization confirmation with a recorded basis, and a robots.txt switch that is locked on unless you own the site or hold written permission. The form is remembered, but the authorization checkbox never is.

**Live Crawler page** – Pause, Resume, Stop, Clear queue, and Continue (after a Stop, from the saved queue). Shows what the crawler is doing, a page-budget bar, statistics, status-code breakdown, a results table and a log. The Dashboard mirrors the same numbers. The crawl lives in a module, not a page, so it keeps running while you open other pages; closing the tab ends it (the browser asks first).

### How the crawler behaves

| Topic      | Behaviour                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope      | Breadth-first. Only seed origins and origins you list are ever requested. Links elsewhere are ignored.                                                                                                                                                                                                                                                                                    |
| URLs       | http and https only. Fragments, tracking parameters (`utm_*`, `fbclid`, `gclid`, …) and parameter order are normalised so duplicates are fetched once. Links to images, archives, documents and scripts are skipped. `<base href>` is ignored.                                                                                                                                            |
| robots.txt | Read once per origin and obeyed per RFC 9309: your product token (`nexuscrawler`) beats `*`, longest rule wins, Allow wins ties, `*` and `$` supported, Crawl-delay honoured (capped at 60 s). Missing (4xx) means allowed; unreadable (5xx, timeout, no response, redirect) means nothing is fetched from that origin. Matching is linear-time, so a hostile file cannot freeze the app. |
| Requests   | `credentials: 'omit'`, no `Referer`, no cookies or auth headers, `cache: 'no-store'`. **Redirects are never followed**; they are reported.                                                                                                                                                                                                                                                |
| Limits     | Per-request timeout that also covers reading the body; response cancelled while streaming once it passes the size limit; page, depth and queue caps; at most 4 parallel requests per origin; minimum 250 ms between requests to sites that are not on this computer.                                                                                                                      |
| Failures   | Timeouts, network errors and 429/502/503/504 are retried a bounded number of times (`Retry-After` honoured, capped at 60 s). Five unhealthy responses in a row halt that origin and skip its queued URLs. 404s do not count as unhealthy.                                                                                                                                                 |
| Parsing    | HTML is parsed with `DOMParser` into a detached document and only read. Scripts do not run, nothing is rendered or inserted. The production CSP blocks inline scripts and a hostile `<base>` as a second layer.                                                                                                                                                                           |

### Browser limits you must understand

- **CORS.** A browser lets a page read another site only if that site sends `Access-Control-Allow-Origin`. Most public sites do not, so crawls of them fail. There is no proxy and no workaround, by design.
- **The browser cannot tell you why.** A CORS refusal, an offline server and a DNS failure all look the same to JavaScript (`TypeError`). The app says "no response (network or CORS)" and never guesses.
- **No User-Agent.** Browsers do not let pages set it, so sites cannot identify this crawler by name. robots.txt rules for `*` therefore apply, and rules written for the token `nexuscrawler` are honoured if present.
- **Private networks.** The app warns when a seed is `localhost` or a private address. Browser-side checks **cannot** detect DNS rebinding or prove where a host name really points, so this is advice, not protection. Crawl only addresses you trust.
- **HTTPS pages and HTTP targets.** A site served over HTTPS (GitHub Pages) cannot fetch ordinary `http://` sites (mixed content). `http://localhost` is allowed by browsers.
- **Tab must stay open.** There is no background worker; a sleeping laptop pauses the crawl.

### Try it on the local test website

```bash
npm run fixtures        # terminal 1: safe sample site on 4400 (CORS) and 4401 (no CORS)
npm run dev             # terminal 2: the app
```

On **New Crawl**, press **Use the local test site**, tick the confirmation and start. Expected result with the defaults: 13 pages fetched, 1 skipped (`/private/secret.html` is disallowed by `robots.txt`). Then try `http://localhost:4401/` to see the CORS limit: nothing can be read and the log says why. The server also offers `/__redirect`, `/__slow`, `/__big`, `/__error` and `/__json` for testing redirects, timeouts, size limits and errors. It binds to `127.0.0.1` only.

### Bugs found while testing

- **ReDoS in my first robots.txt matcher.** A test with a pathological pattern made the regex-based matcher hang the test run. It was replaced by a linear-time glob matcher, with tests for hostile patterns.
- **Mock "no Content-Type" was not empty.** `new Response("text")` silently adds `text/plain`; the test site now sends bytes so the case is really tested.
- **Dashboard test flakiness under load.** Lazy page chunks are slow on first use when many test files run in parallel; the test timeout for async queries was raised.
- Real Chrome showed one extra console message: the production CSP blocks the fixture's hostile `<base href>` (`base-uri 'self'`). That is the CSP working, and it is expected.

## What Stage 2 adds

- **Routing**: React Router with `HashRouter` (URLs look like `/#/leads`), so GitHub Pages and Cloudflare Pages need no rewrite rules and a page refresh never 404s. Pages are lazy-loaded and code-split.
- **App shell**: collapsible animated sidebar on desktop (preference saved in localStorage), slide-out drawer on phones and tablets (focus trap, Escape to close, closes after navigating), skip link, a screen-reader announcement on each navigation, and a browser tab title per page.
- **Eight pages**: Dashboard (functional), plus New Crawl, Live Crawler, Lead Explorer, Extraction Rules, Crawl History, Export Center and Settings. Pages whose features belong to later stages list what is coming and show **no fake data or dead controls**. Settings already has a working sidebar preference.
- **Dashboard**: the required metrics (pages discovered, pages processed, unique leads, failed requests, queue size, crawl duration, success rate), live activity feed, lead discovery chart and responsible-crawling principles. Numbers animate with Framer Motion; screen readers get the final value, and reduced-motion users get an instant update. Activity text is always rendered as plain text, never HTML (tested with an XSS payload).
- **Live store** (`src/store/metrics-store.ts`): the crawler engine will write here. The feed and chart are capped (200 events, 500 points) so a long crawl cannot grow memory without limit. The UI never writes back, so animation cannot slow crawling.
- **Not built yet, by design**: the crawl network graph (Stage 7, shown as an honest placeholder), success rate shows an en dash until at least one page is processed.

### Bug found by real-browser testing

Collapsing the sidebar made the active-link highlight stretch over the whole sidebar and block clicks on the Expand button. Cause: Radix `TooltipTrigger asChild` merges class names by string-joining, which turned a React Router `className` _function_ into text and dropped `relative`. jsdom has no layout engine, so unit tests passed. Fixed by computing the active state with `useMatch` and passing a plain string, with a regression test and a code comment explaining why.

## What Stage 1 contains

### Design system

- **Tokens** live in two places on purpose: `src/styles/index.css` (Tailwind `@theme`, used by classes) and `src/design/tokens.ts` (used from TypeScript by Recharts and SVG graphs later). `tokens.test.ts` fails if they drift apart.
- **Brand palette**: background `#080B14`, cards `#111827`, cyan `#00D4FF`, purple `#8B5CF6`, success `#22C55E`. Fonts: Inter (UI) and JetBrains Mono (code), bundled locally through Fontsource, so there are no CDN calls.
- **Accessible by test, not by hope**: 21 contrast requirements are asserted in `tokens.test.ts` (WCAG AA: 4.5:1 for text, 3:1 for input borders and focus rings). That test caught a real problem during development, so the destructive button fill is `#B91C1C`. The brand purple only reaches about 4.1:1 on cards, so it is used for fills, borders and glows, and purple _text_ uses the lighter `#A78BFA`.
- **Components** (`src/components/ui`): Button (variants, sizes, loading, `asChild`), Card (solid, glass, neon), Badge, Input, Label, Switch, Tooltip, Skeleton, Spinner. Built on Radix primitives with class-variance-authority, following shadcn/ui conventions, owned in your repo so you can edit them.
- **Motion**: Framer Motion is wrapped in `MotionConfig reducedMotion="user"`, and CSS animations are neutralised under `prefers-reduced-motion`.
- **Showcase page** (`src/pages/DesignSystemPage.tsx`) renders every primitive. It now lives at the `/design-system` route.

### Security baseline

- A strict **Content-Security-Policy** meta tag is injected into the production build only (`src/lib/csp.ts`, wired in `vite.config.ts`). No inline or eval'd scripts, no frames, no plugins, no form posts. `connect-src` allows http(s) because the crawler must fetch user-chosen origins.
- `referrer` is set to `no-referrer`.
- Dependencies are pinned exactly. `npm audit` reported 0 vulnerabilities at build time.
- Later stages parse fetched HTML only with `DOMParser` (inert) and never inject it into the page.

### Deployment (static only)

`vite.config.ts` uses a relative base (`./`), so one build works on:

- **GitHub Pages**: use the included workflow (see "Deployment" under Stage 8) or publish `dist/` yourself. The router uses hash URLs, so no 404 rewrite is needed.
- **Cloudflare Pages**: build command `npm run build`, output directory `dist`.
- Any static host or `npm run preview`.

To force an absolute base path, set `VITE_BASE`, for example `VITE_BASE=/nexus-crawler/ npm run build`.

## Browser limits you should know about (summary; details in Stage 3 above)

A website must opt in to being read cross-origin. Most sites do not send `Access-Control-Allow-Origin`, so browser `fetch` fails for them. NEXUS CRAWLER will not work around this with proxies or by bypassing access controls. It crawls your own sites, sites that send permissive CORS headers, explicitly configured origins and user-provided URLs. Sources that cannot be reached will be reported as unavailable, never as searched.

## Folder structure

```
nexus-crawler/
├── .editorconfig  .gitattributes  .gitignore
├── .github/workflows/ (ci.yml, deploy-pages.yml)
├── .vscode/ (extensions.json, settings.json)
├── e2e/ (helpers.ts and 8 *.spec.ts files)      # Playwright end-to-end tests
├── playwright.config.ts, tsconfig.e2e.json
├── fixtures/ (server.mjs, site/*.html, extraction/*.html)   # local test website and extraction samples
├── index.html, package.json, package-lock.json, README.md
├── tsconfig.json, tsconfig.app.json, tsconfig.node.json
├── vite.config.ts            # Vite + Vitest config, CSP plugin, "@" alias
├── public/ (favicon.svg, _headers)   # _headers is for Cloudflare Pages / Netlify
└── src/
    ├── main.tsx              # HashRouter + MotionConfig
    ├── App.tsx               # route table
    ├── App.test.tsx          # shell, routing, sidebar, drawer tests
    ├── app/
    │   ├── navigation.ts     # the 8 modules (single source for sidebar + router)
    │   ├── routes.tsx        # lazy page registry
    │   └── navigation.test.ts
    ├── crawler/              # engine, robots, url, config, fetch-page, parse, session (+ tests)
    ├── components/
    │   ├── brand/logo.tsx
    │   ├── layout/           # app-shell, sidebar, mobile-nav, nav-list, page-header,
    │   │                     # empty-state, route-announcer, page-skeleton
    │   └── ui/               # badge, button, card, input, label, modal, native-select,
    │                         # progress, skeleton, spinner, switch, textarea, tooltip
    ├── design/ (tokens.ts, tokens.test.ts)
    ├── features/dashboard/   # animated-number, metric-card, activity-feed,
    │                         # lead-discovery-chart, network-graph-card, crawl-status-badge
    ├── features/crawl/       # results-table, crawl-log, outcome labels
    ├── extraction/           # types, normalize, selector, builtins, extract, ruleset (+ tests)
    ├── leads/                # types, match, keywords, score, suppression, dedupe, filter (+ tests)
    ├── history/              # types, validate (+ tests)
    ├── storage/              # db (Dexie), persistence (+ tests)
    ├── exports/              # csv, leads-export, import, download (+ tests)
    ├── features/history/     # history-detail, status-badge
    ├── analytics/            # summary, keyword-stats, geo, graph, summary-export (+ tests)
    ├── discovery/            # platforms, sources, brief, search-links, url-list (+ tests)
    ├── features/analytics/   # ranked-bars, segmented-bar, world-map, land
    ├── features/discovery/   # tabs, plan-tab, results-tab, history-list, url-import, source-table
    ├── features/storage/     # persistence-notice, data-controls
    ├── features/leads/       # lead-table, lead-detail, keyword-panel, suppression-panel, badges
    ├── features/extraction/  # rule-editor, preview-panel, records-table, sample page
    ├── features/new-crawl/   # form model, number-field (+ tests)
    ├── hooks/use-page-title.ts
    ├── lib/                  # utils, format, color, csp, metrics, safe-storage (+ tests)
    ├── pages/                # DashboardPage, SettingsPage, NotFoundPage, PlannedPage,
    │                         # DesignSystemPage, and 5 stage pages
    ├── store/                # ui-store, crawl-draft-store, rules-store, lead-settings-store (persisted);
    │                         # metrics-store, crawl-store, leads-store, history-store (working copies;
    │                         # saved to IndexedDB by storage/persistence), persistence-store (status)
    ├── styles/index.css      # Tailwind @theme tokens and utilities
    └── test/ (setup.ts, render-app.tsx, mock-site.ts, crawl-helpers.ts)
```

## Verification record (Stage 8)

Run in a Linux container with Node 22 and the system Google Chrome (Playwright's own browser download is not possible there), then repeated on an unzipped copy with `npm ci`:

- `tsc -b`: no errors. `vite build`: succeeded. `npm audit`: 0 vulnerabilities.
- `vitest run`: 753 tests in 56 files pass (3 new: the Cloudflare headers file matches the built policy).
- `playwright test`: 52 tests pass in real Chrome against the production build and the local fixture sites. Total run time about three minutes.
- axe-core found real problems on first run (listed above); all were fixed and the scans now report none, with and without data, at desktop and phone width.
- A deliberate mutation (removing the focus-return fix) made the matching Playwright test fail, then pass again once restored, so the tests can fail.

**Not verified:**

- **A native Windows run**, including your i5-4670S with 8 GB. The performance figures are from a Linux container and will differ.
- **Browsers other than Chromium** (Firefox, Safari). Only Chrome was used.
- **The GitHub Actions workflows** and an actual GitHub Pages or Cloudflare Pages deployment: they only run on those services.
- **Crawling any real third-party site**, deliberately: tests use only local fixtures.
- **A screen reader** (NVDA, VoiceOver). axe-core and keyboard tests catch many problems but not all; a real screen-reader pass is still worthwhile.
- **Several browser tabs open at once** (the last save wins).
- Automated accessibility tools find only part of the possible problems; this is not a certification of WCAG conformance.

## Verification record (Stage 7)

Run in a Linux sandbox with Node 22, then repeated on an unzipped copy with `npm ci`:

- `tsc -b`: no errors. `vite build`: succeeded. `npm audit --audit-level=high`: 0 vulnerabilities. No new dependencies were added.
- `vitest run`: all tests pass (750 in 55 files; 65 new since Stage 6: analytics maths, the country index, graph layout, search-query building and operator stripping, source catalog honesty, URL-list parsing, plan store, the engine's discovery-tree recording, and the Global Discovery page, graph card and chart components).
- Real headless Chrome against the production build and the local fixture server, 27 new checks: the Dashboard graph has 14 nodes and 13 lines for the 13-page fixture crawl plus one robots-blocked page, selecting a node shows its route back to the start, search links carry the built query and open safely, Facebook is shown as link-only, URL import splits crawlable, social and ignored addresses and leaves the permission box unticked, the map draws bubbles only for recognised countries and reports the rest, the summary CSV has one BOM and merged country names, saved plans survive a reload, keyboard tab navigation, reduced motion, 390 px mobile layouts, and **the app made no request to any host outside the local machine** (no search engine, no social site). The Stage 3 to 6 browser checks (22, 18, 19, 26) were re-run and still pass.
- The results screens were also inspected as screenshots. One defect found that way, truncated legend labels in the split bars, was fixed.

**Not yet verified:** a native Windows run; very large crawls (the graph caps at 120 drawn pages); several tabs open at once; Playwright end-to-end tests and deployment (Stage 8).

## Verification record (Stage 6)

Run in a Linux sandbox with Node 22, then repeated on an unzipped copy with `npm ci`:

- `tsc -b`: no errors.
- `vitest run`: all tests pass (685 in 50 files; 104 are new since Stage 5, covering validation of stored and imported data, the IndexedDB layer on `fake-indexeddb`, history, CSV and JSON export and import, and the History, Export Center and Settings pages). Tests use in-memory records and local fixtures only.
- `vite build`: succeeded. `npm audit --audit-level=high`: 0 vulnerabilities.
- Real headless Chrome against the production build and the local fixture server, 26 new checks: leads and history really present in IndexedDB after a crawl, both restored after a reload, the Dashboard count matching, a CSV download under the production CSP (BOM, CRLF, a `+` phone number protected with an apostrophe, no unprotected formula cell), JSON export envelope, full backup, deleting leads then restoring from the backup, a foreign JSON file refused, a crawl left "running" shown as interrupted and a damaged row skipped with a notice, delete-everything leaving every table empty, the app saying "Nothing is being saved" when IndexedDB is blocked, and no horizontal scroll at 390 px on History, Export Center and Settings. The Stage 3 (22), Stage 4 (18) and Stage 5 (19) browser checks were re-run and still pass.
- The browser console shows one expected CSP refusal (`base-uri`) while crawling the deliberately hostile fixture page, which contains a `<base>` tag. That refusal is the protection working.

**Not yet verified:** a native Windows run; behaviour with several tabs open (last save wins); very large IndexedDB datasets in a real browser; Playwright end-to-end tests (Stage 8).

## Verification record (Stage 5)

Run in a Linux sandbox with Node 22, then repeated on an unzipped copy with `npm ci`:

- `tsc -b`: no errors.
- `vitest run`: all tests pass (581 in 39 files; 83 are new since Stage 4, covering dedupe collisions, phone forms, keyword scoring, suppression, the stores and the Lead Explorer page). Tests use in-memory records and local fixtures only.
- `vite build`: succeeded. `npm audit --audit-level=high`: 0 vulnerabilities.
- Real headless Chrome against the production build and the local fixture server, 19 checks: a crawl producing one merged lead with both source pages, the Dashboard count matching the explorer, the detail dialog (focus trapped, Escape returns focus to the lead), keywords re-scoring a lead as relevant, keywords surviving a reload while leads do not, suppressing a lead and a re-crawl not bringing it back (and bringing it back once the entry is removed), delete all, no crawled script running, no unexpected console output, and no horizontal scroll or dialog overflow at 390 px. The Stage 3 (22) and Stage 4 (18) browser checks were re-run and still pass.

**Not yet verified:** a native Windows run; the table with thousands of leads in a real browser (it shows 50 at a time; merging 5,000 leads plus 5,000 duplicates is covered by a unit test that runs in well under a second); Playwright end-to-end tests (Stage 8).

## Verification record (Stage 4)

Run in a Linux sandbox with Node 22, then repeated on an unzipped copy with `npm ci`:

- `tsc -b`: no errors.
- `vitest run`: all tests pass (498 at the time of writing; about 170 are new in `src/extraction`, the rules page, the rules store and the session). Tests use local fixtures and in-memory fake networks only.
- `vite build`: succeeded. `npm audit --audit-level=high`: 0 vulnerabilities (see the delivery message for the final run).
- Real headless Chrome against the production build and the local fixture server, 18 checks: the sample preview, example rules, invalid selector message, hostile HTML shown only as text with nothing run, rules surviving a reload, export (valid JSON, no ids), bad import refused, import restoring rules, a fixture crawl producing candidate leads with attribution, safe external links, the Dashboard count, and no horizontal scroll at 390 px.

**Not yet verified:** a native Windows run; extraction on real third-party sites (deliberately never automated); Playwright end-to-end tests (Stage 8).

## Verification record (Stage 3)

Run in a Linux sandbox with Node 22, then repeated on an unzipped copy with `npm ci`:

- `tsc -b`: no errors.
- `vitest run`: 24 files, 328 tests passed (180 in `src/crawler`, using a fake network and a virtual clock; no real website is ever contacted by a test).
- `vite build`: succeeded; CSP tag present (`connect-src 'self' http: https:`).
- `npm audit --audit-level=high`: see the result in the delivery message.
- Real headless Chrome against the production build and the local fixture server, 22 checks: full crawl (13 fetched, 1 robots-skipped, 0 failed), the hostile fixture's script did not run, Dashboard mirrors the crawl, redirect rejected, JSON reported as not HTML, 500 and 404 reported, a streaming 4 MB body cancelled at the 2 MiB limit, CORS-blocked origin reported honestly with nothing fetched, Stop aborts a slow request in about 70 ms, no new pages while paused then resume completes, no horizontal scroll at 390 px on both new pages.

**Not yet verified:** a native Windows run; crawling a real third-party website (deliberately never automated); Playwright end-to-end tests (Stage 8). Extraction, leads and storage do not exist yet, so a crawl records pages but no leads, and nothing survives a reload.

## Verification record (Stage 2)

Run in a Linux sandbox with Node 22, then repeated on an unzipped copy with `npm ci`:

- `tsc -b`: no errors.
- `vitest run`: 16 files, 120 tests passed.
- `vite build`: succeeded; pages are code-split (largest chunk is the Dashboard at about 128 kB gzip because it includes Recharts); CSP tag present in `dist/index.html`.
- `npm audit --audit-level=high`: 0 vulnerabilities.
- Headless Chrome on the production build: all 10 routes (8 modules, design system, 404) render one `h1` with the right tab title, no console errors or warnings, no horizontal scroll at 1280 px and 390 px, deep-link refresh keeps the route, sidebar collapse persists across reload, mobile drawer opens, traps focus and closes on navigation.
- Headless Chrome on the dev server with data injected into the real store: metrics, chart and activity feed render and update.

**Not yet verified:** a native Windows run, and Playwright end-to-end tests (Stage 8). Metrics are zeros until the Stage 3 crawler exists; the populated screenshots were produced by injecting test data into the store, not by a real crawl.

## Troubleshooting

| Symptom                                                    | Fix                                                                                                                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm` is not recognised                                    | Reinstall Node LTS and reopen VS Code so the terminal picks up PATH.                                                                                                             |
| PowerShell: "running scripts is disabled"                  | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or use Command Prompt or Git Bash as the VS Code terminal.                                                            |
| `Unsupported engine` or Vite refuses to start              | Your Node is older than 20.19. Install the current LTS.                                                                                                                          |
| `EPERM` or `EBUSY` during `npm install`                    | Close other terminals and editors using the folder, pause antivirus scanning for the project folder, delete `node_modules`, retry. Keep the project out of OneDrive.             |
| Port 5173 already in use                                   | `npm run dev -- --port 5174`                                                                                                                                                     |
| Slow install or build on an older PC                       | Close other apps. `npm ci` after the first install is faster and reproducible.                                                                                                   |
| Tailwind classes show no IntelliSense                      | Install the Tailwind CSS IntelliSense extension; `.vscode/settings.json` already silences the `@theme` lint warning.                                                             |
| Page shows 404 after refresh on a host                     | Should not happen: the app uses hash URLs (`/#/leads`). Make sure you opened the site root and not a deep file path.                                                             |
| White screen on GitHub Pages                               | Run `npm run build` again (the base is relative) and confirm you published the contents of `dist/`, not the repo root.                                                           |
| `Executable doesn't exist` when running `npm run test:e2e` | Run `npx playwright install chromium` once, or set `PLAYWRIGHT_CHROME_PATH` to your Chrome or Edge `.exe` (see "End-to-end tests").                                              |
| Playwright says a port is already in use                   | Another `npm run preview` or `npm run fixtures` is running. Close it, or leave it: tests reuse servers already on ports 4173, 4400 and 4401.                                     |
| End-to-end tests fail right after you changed code         | `npm run test:e2e` rebuilds first. If you run `npx playwright test` directly, run `npm run build` before it, because the tests use the built files.                              |
| A crawl to some website shows "blocked by the browser"     | The site does not allow other websites to read it (no CORS). This is a browser rule and the app will not bypass it. Crawl your own site (add the header) or sites that allow it. |
| Fonts look different                                       | Fonts are bundled; hard-refresh (Ctrl+Shift+R) to clear a stale cache.                                                                                                           |
| CRLF/LF warnings in Git                                    | `.gitattributes` normalises to LF. Run `git add --renormalize .` once.                                                                                                           |

## License

MIT
