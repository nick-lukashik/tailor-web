Source: https://playwright.dev/docs/test-agents and the Skills shipped in node_modules/playwright-core/lib/tools/skills/ (playwright-cli, playwright-trace, playwright-component-testing). Rules condensed from those plus https://playwright.dev/docs/best-practices, https://playwright.dev/docs/test-webserver, https://playwright.dev/docs/accessibility-testing

# Playwright Test 1.65 and @axe-core/playwright 4.14

Official agent tooling. Optional, and the owner decides. Re-run both commands after a Playwright upgrade.
- `npx playwright init-skills` copies the three shipped Skills into `.claude/skills/` (`--loop=agents` copies
  them into `.agents/skills/` instead).
- `npx playwright init-agents --loop=claude` generates the planner, generator and healer test agents.

## Running (agent-safe)

- Run `PLAYWRIGHT_HTML_OPEN=never pnpm exec playwright test`, or the package script with that variable, so
  the HTML report never opens and blocks.
- Narrow a run with a file path, `-g "<title>"`, `--project=<name>` or `--last-failed`.
- To debug a failure, read the trace without a browser: `npx playwright trace open <trace.zip>`, then
  `trace actions`, `trace errors`, `trace requests`, `trace console`, and `trace close` when done.
- For interactive debugging, run `playwright test --debug=cli` in the background, attach with
  `npx playwright cli attach <session>`, and stop it afterwards.
- If browsers are missing, `npx playwright install chromium` downloads them. Ask first.

## Project setup

- Tests live in `e2e/` and run against the production build (standalone server). `webServer` in
  `playwright.config.ts` starts it together with the mock API that `API_URL` points to. Don't switch e2e to
  `next dev`.
- `page.route()` intercepts only browser requests. Server-side calls (RSC prefetch, and the `/api/*` handler
  calling the backend) reach the mock API server, so change server-side data there.
- Use `baseURL` with relative paths: `page.goto('/')`.
- Never set `bypassCSP: true`. E2E must exercise the real nonce CSP. Failing on unexpected `console` errors
  catches CSP violations.
- For i18n, cover `?lang=` and the locale cookie (`context.addCookies`). `test.use({ locale: 'ru-RU' })` sets
  `Accept-Language`, which decides nothing: use it to check that such a first visit is still in English. Take
  UI strings from the messages JSON (`e2e/fixtures.ts` exports `en` and `ru`), not hardcoded copies; data from
  the mock API (seed titles) may be literal.
- Start every test from the mock's seed (the `page` fixture in `e2e/fixtures.ts` resets it) and import
  `test`/`expect` from `./fixtures`: it also fails the test on any CSP violation in the console.
- The mock validates a save by the contract's JSON Schema (`src/lib/profile/json-schema.ts` over
  `e2e/mock-api/openapi.json`) and the profile service's checks across sections (`e2e/mock-api/profile-checks.ts`), so
  400s name real paths. Its hooks (`mockApi` in `e2e/fixtures.ts`): `clearProfile()` (404 before the first save),
  `saveElsewhere()` (the next save is a 409), `pdf('busy' | 'unprocessable')` (503 / 422 for the master CV),
  `vacancyId(company)` (a seeded vacancy's id), `clearVacancies()`, `manyVacancies(n)` (paging), `clearPool()`, `quietNorthwind()`. The
  pool's seed: seven applications on the seeded vacancies (`e2e/mock-api/pool.ts`); a match moves queued → running →
  done on each read of its application; a CV version moves queued → composing → checking → rendering → ready on each
  read of the application, its versions or the pool (Northwind Labs has two ready ones, with texts that differ and a
  report), and `failNextCv()` makes the next one fail (`fit_failed`). Its PDF and page image are small invented files. The agenda (`e2e/mock-api/agenda.ts`): settings in
  Europe/Berlin (follow-up 10 days, no daily limits); Northwind has an HR screen today at 16:00 and a tech
  interview tomorrow, Larkfield a past rejected one; three mail tasks (one done); the funnel is six weeks up to this
  one with a sheet's week (applied 10) and the estimate «Sep–Nov (estimate)»; two links wait for a text (Cobalt's and a
  standalone one). An interview ahead of its application moves its status; `quietNorthwind()` ends Northwind's
  interviews and makes it quiet for three weeks (a "No answer?" row).
  Packs (`e2e/mock-api/packs.ts`): Northwind Labs has a ready one (twelve questions, two facts missing, consent and
  EEO left to the person); a new one moves queued → writing → checking → ready on each read of the packs. Intake rules of
  the mock: a link with `needs-text` cannot be read, a text with `!fail` fails to parse once, a link already in the
  base is a duplicate; each read of a run moves its items one stage on.

## Writing tests

- Find elements with `getByRole(..., { name })` first, then `getByLabel` or `getByText`, and `getByTestId` as a
  last resort. No CSS or XPath chains, and no `nth()` unless order is the behavior under test.
- Use web-first assertions only: `await expect(locator).toBeVisible()`, `toHaveText`, `toHaveURL`,
  `toHaveTitle`. Use `toMatchAriaSnapshot` for region structure.
- Never use `waitForTimeout`, `waitForSelector`, `waitForNavigation`, `networkidle`, `{ force: true }`,
  `page.$` / `$eval` / element handles, or a committed `page.pause()`. Biome's playwright domain flags these,
  and also flags missing `await`.
- Each test gets a fresh context, so never depend on test order. Share setup with fixtures (`test.extend`).
  Use `test.step` for readable reports.

## Accessibility (axe)

```ts
import AxeBuilder from '@axe-core/playwright'

const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
expect(results.violations).toEqual([])
```

- Scan once the page is in the state under test (for example, with the dialog open). Narrow the scope with
  `.include()` / `.exclude()`.
- `.disableRules([...])` needs a comment explaining why. Scan every locale. The UI has one theme (dark), so
  there is no color-scheme matrix.
