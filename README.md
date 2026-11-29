# tailor-web

The site of Tailor on `tailor.<domain>`: a CV and a cover letter for each vacancy. Open only to people whose id-api token carries the `tailor` role; anyone else is redirected to the platform's landing and sees nothing of it.

Tailor is being rewritten from scratch, screen by screen. Step 1.1 brought a new design (the platform's UI kit `@nick-lukashik/ui`, "Mono Brutal") and the **Profile** screen; step 1.2 added **Vacancies**: adding them (links or a text) with each one's progress, the base with filters, and the vacancy card; step 1.3 added **Applications** (`/pool`): the person's pool with its statuses, groups and the match of each vacancy with the profile; steps 1.4 and 1.5 brought the tailored CV and the pack (form answers and texts); step 1.6 adds **Today** (`/today`, where `/` leads): what to apply to (no daily limits, D-158), applications with no answer, interviews and mail tasks, plus the funnel, interviews, mail tasks, links waiting for a text, and the tracker's settings, so a day of applying needs no spreadsheet. The site talks to one backend, [`tailor-api-gateway`](https://github.com/nick-lukashik/tailor-api-gateway), which passes the profile routes to tailor-api-profile and serves the vacancy routes from the services behind it (a copy of its OpenAPI document is `e2e/mock-api/openapi.json`; the bundled mock serves the same contract for development and tests).

Created from [`next-starter`](https://github.com/nick-lukashik/next-starter) (`.template-version`) plus the API part of [`next-example`](https://github.com/nick-lukashik/next-example) (the `/api` proxy, TanStack Query, the typed client, toasts).

## What is inside

- Next.js 16.4 (App Router, `output: 'standalone'`, React Compiler, typed routes), React 19.3, TypeScript 7 strict, Node 26, pnpm 12.
- UI: `@nick-lukashik/ui` 0.3 (shadcn/ui on radix-ui, restyled): black and white, square corners, 1px lines, one green for "live" and focus, Martian Mono and Sofia Sans Extra Condensed. One dark theme. AA contrast, checked by axe.
- TanStack Query 5: the profile, the base, the card, the pool and an application are read on the server and handed to the browser through `HydrationBoundary`; an intake run, a new parse and a match are polled while they move.
- Typed API client: types from OpenAPI (`openapi-typescript`), `ApiError` for the error contract, query key factory.
- Metadata: title/description in both languages, canonical, hreflang, Open Graph and Twitter, OG image, icons, manifest, JSON-LD, all neutral (they name only "Tailor"). Not for search engines: `robots.txt` disallows everything, every page says `noindex`, no sitemap.
- Security: per-request nonce CSP (no `unsafe-inline` for scripts or styles in production), security headers, `/api` proxy on the same origin with a 1 MiB body cap, deadlines and a request header allow-list ([identity model](docs/auth.md)).
- EN and RU without a locale in the URL.
- Env through Zod, Pino JSON logs with request id, `/health/live` and `/health/ready` probes, 404 and error pages.
- Biome, Vitest, Playwright with axe, Dockerfile, CI, Renovate.
- Agent rules: [AGENTS.md](AGENTS.md) and [.claude/rules/](.claude/rules/).

## Getting started

Requires Node 26 and pnpm 12. `@nick-lukashik/ui` comes from GitHub Packages (`.npmrc`; the token is user-level, see the `packages` README, "Installing").

```bash
pnpm install
pnpm env:local          # .env.local from .env.example
pnpm mock:api           # terminal 1: mock API on :4001 (one invented profile, saved three times; seven invented vacancies)
pnpm dev                # terminal 2: http://localhost:3000
```

Without `ID_URL`, `ID_API_URL` and `SESSION_SECRET` the site has no accounts: pages and `/api` work as nobody, which is what the mock and a backend in its "open" access mode expect. To use the real backend, run `tailor-api-gateway` and the services behind it (their READMEs, "Getting started") with the gateway on `:4001` instead of the mock. Production build locally: `pnpm build && pnpm start` (the same `server.js` as in the container).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | dev server on `:3000` |
| `pnpm build` / `pnpm start` | standalone build and running it |
| `pnpm verify` | Biome + `next typegen && tsc` + Vitest + build |
| `pnpm test:e2e` | Playwright against the build and the mock API (run `pnpm build` first; browser: `pnpm exec playwright install chromium`) |
| `pnpm test` | unit tests |
| `pnpm lint` / `pnpm format` | Biome check / fix |
| `pnpm api:types [source]` | take the gateway's OpenAPI document (the argument or `OPENAPI_URL`: a file, `file://` or `http(s)://`) into `e2e/mock-api/openapi.json`, then regenerate `src/lib/api/schema.d.ts` from it; without a source only regenerate; `-- --check` fails if the file is stale |
| `pnpm mock:api` | mock API (`PORT`, `MOCK_DELAY_MS`) |
| `pnpm env:local` | create or update `.env.local` |

## Where things are

| What | Where |
|---|---|
| The Profile screen: loading, the editor, saving, dialogs | `src/app/(private)/profile/page.tsx`, `_components/profile-screen.tsx` |
| The editor's state (saved profile, draft, issues, open items) | `_components/editor-state.ts` |
| Which control edits which field, all 15 sections | `src/lib/profile/form-spec.ts` |
| Controls: text, number, month, select, switch, tags, repeatable items, ratings | `_components/fields.tsx`, `item-list.tsx`, `tag-input.tsx` |
| Cases by employment, with filters | `_components/cases-section.tsx` |
| Section navigation, problems, save bar, versions, import, master CV | `_components/section-nav.tsx`, `problems.tsx`, `save-bar.tsx`, `versions-sheet.tsx`, `import-dialog.tsx`, `master-cv-button.tsx` |
| The document apart from React: paths, issues, diff, import, the JSON Schema reader | `src/lib/profile/` |
| QueryClient: browser singleton, one per request on the server, devtools in dev only | `src/lib/query/`, `src/app/providers.tsx` |
| Vacancies: the base with its filters, the quick add bar | `src/app/(private)/vacancies/page.tsx`, `_components/vacancy-base.tsx`, `vacancy-filters.tsx`, `quick-add.tsx` |
| Adding vacancies: the form, a run's progress, a text for an item | `src/app/(private)/vacancies/add/_components/` (`add-screen.tsx`, `intake-form.tsx`, `intake-progress.tsx`, `attach-text-dialog.tsx`) |
| The vacancy card: requirements, skills, how to apply, raw text, report, versions | `src/app/(private)/vacancies/[id]/_components/` (`vacancy-card.tsx`, `requirements-table.tsx`) |
| Vacancy filters in the address, intake helpers | `src/lib/vacancies/` (`filters.ts`, `intake.ts`) |
| Applications: the pool with counts, filters, sorting, a bulk status change | `src/app/(private)/pool/page.tsx`, `_components/pool-screen.tsx`, `pool-badges.tsx` |
| An application: what the person sets, history, earlier applications, the match | `src/app/(private)/pool/[id]/_components/` (`application-screen.tsx`, `match-view.tsx`) |
| Today: apply, with what is ready, no answer, interviews, tasks, links waiting for a text | `src/app/(private)/today/_components/today-screen.tsx` |
| The applications' parts (list, funnel, interviews, tasks, needs text, settings) | `src/app/(private)/pool/_components/pool-nav.tsx`, `pool-part.tsx` |
| The funnel: totals, conversions against goals, the weekly chart and table, the estimate | `src/app/(private)/pool/funnel/_components/` (`funnel-screen.tsx`, `funnel-chart.tsx`), `src/lib/agenda/funnel.ts` |
| Interviews and mail tasks: lists, dialogs, the blocks of an application | `src/app/(private)/pool/{interviews,tasks}/_components/`, `pool/_components/{interview,task}-dialog.tsx`, `pool/[id]/_components/agenda-blocks.tsx` |
| Links waiting for a text; the tracker's settings | `src/app/(private)/pool/needs-text/_components/`, `pool/settings/_components/`, `src/lib/agenda/settings.ts` |
| «В отклики» from the base and the card; «Разобрать заново» on the card | `src/app/(private)/vacancies/_components/add-to-pool.tsx`, `[id]/_components/reparse.tsx` |
| Pool filters, counts and sorting in the address | `src/lib/pool/filters.ts` |
| API client, errors, keys and query options | `src/lib/api/` (`client.ts`, `errors.ts`, `profile.ts`, `vacancies.ts`, `pool.ts`, `agenda.ts`, `types.ts`) |
| Nothing is indexed (noindex everywhere, robots.txt disallows all) | `src/app/layout.tsx`, `src/app/robots.ts` |
| `/api/*` → `API_URL/api/v1/*` proxy with the person's token | `src/app/api/[...path]/route.ts` |
| Session cookie, refresh, sign-out | `src/lib/session/`, `src/proxy.ts`, `src/app/auth/` |
| Only the `tailor` role: the redirect to the landing, the 404 of `/api` | `src/proxy.ts`, `src/lib/session/claims.ts`, `src/app/api/[...path]/route.ts`, `src/app/(private)/layout.tsx`, `src/lib/session/access.ts` |
| Body cap, request header allow-list | `src/lib/http/body-limit.ts`, `src/lib/http/forwarded-headers.ts` |
| Identity model and threat model | `docs/auth.md` |
| CSP, nonce, locale, request id | `src/proxy.ts`, `src/lib/security/` |
| Metadata, robots, OG, icons, manifest, JSON-LD | `src/app/layout.tsx`, `src/app/{robots,manifest}.ts`, `src/app/{opengraph-image,icon,apple-icon}.tsx`, `src/lib/seo/` |
| Locales | `src/i18n/` |
| Design: the kit's styles, fonts, header, footer | `src/app/globals.css`, `src/app/fonts.ts`, `src/components/` |
| Env | `src/lib/env/` |
| Logs | `src/lib/logger.ts`, `src/instrumentation.ts` |
| 404 and errors | `src/app/not-found.tsx`, `error.tsx`, `global-error.tsx` |
| Mock API and e2e | `e2e/` (`servers.ts`: ports and budgets of the test servers) |

## How it works

**The API proxy is a route handler, not `rewrites`.** `rewrites` in `next.config.ts` are evaluated at build time, which would bake the API address into the image. The route handler reads `API_URL` at startup (one image for every environment), forwards the request id and an allow-list of headers, enforces the body cap and deadlines below, writes a log line and answers with a contract error when the API is down. The browser talks only to its own origin: no CORS, `connect-src 'self'` in the CSP. The one exception is analytics: with `GTM_ID` set, `connect-src` also allows Google's hosts, for Tag Manager and Google Analytics only. `/api/<route>` goes to `API_URL/api/v1/<route>`, and only the routes the screens use are exposed (`me`, `profile`, `vacancies`, `pool`; `UPSTREAM_ROUTES`). With accounts on, a write (`POST`, `PUT`, `PATCH`, `DELETE`) needs a session (else `401` without reaching the API) and must come from this site (`Origin`, or `Sec-Fetch-Site: same-origin`; else `403`). `src/proxy.ts` does not run for `/api`: for every request it matches, Next.js buffers the body (up to 10 MB) and waits for all of it before the route handler starts, which would defeat the cap and the body deadline.

**Headers to the API.** The proxy and `serverApi` forward `accept`, `accept-language`, `content-type`, `user-agent`, the request id, and `x-forwarded-for` set to the one address in `x-real-ip` (written by Traefik's `real-ip` middleware, so the API's per-client rate limit still sees the visitor). Everything else is dropped, `authorization`, `cookie`, the client's `x-forwarded-*` and `x-user-*` included. The one identity header is `authorization: Bearer <access token>`, built by this server from the session cookie: [docs/auth.md](docs/auth.md).

**Data.** Query options take the client as the first argument: Server Components pass `await serverApi()` (straight to `API_URL`), client components pass `browserApi` (through `/api`). Same key, same cache.

**Locale.** `?lang=en|ru` > `nl_locale` cookie, on the whole domain > `en`; the browser's language does not decide. `?lang=` rewrites the cookie. `src/proxy.ts` picks the locale and the server renders `<html lang>`. Every URL of the hreflang cluster is its own canonical: `/path?lang=<locale>` points to itself, the bare path to the bare path. hreflang lists both languages, `x-default` is the path without the parameter.

**UI and theme.** Components come from `@nick-lukashik/ui` (shadcn/ui on radix-ui, restyled; `cn` from the `cn` package); the site keeps no copies. One dark palette, the kit's tokens. No theme switch, no `dark:` classes (a unit test rejects them). What the kit lacks (a tag input, repeatable items) is built here from its tokens.

**CSP and styles.** Production `style-src` is `'self' 'nonce-…'` plus two hashes, without `unsafe-inline`. Three things follow. The kit's switches render a `style` attribute on the server, so the profile form is rendered in the browser only (a skeleton until hydration). Sonner injects its stylesheet as a `<style>` element at runtime, which cannot carry a nonce, so `src/lib/security/csp.ts` allows exactly that stylesheet (and the empty `<style>` it appends first) by SHA-256; a unit test recomputes the hash from `node_modules/sonner`. The scroll lock of an open dialog adds a `<style>` too, and that one takes the page's nonce (`get-nonce`, `src/app/providers.tsx`). The e2e suite fails on any CSP violation.

**404.** A route that can answer 404 must not have a `loading.tsx` above it: a stream that has started has already sent 200. No route has one now.

## Accounts

The account is the one session cookie of every site under the domain (copied from `landing-web`, its README "Accounts"; design: `docs/identity.md` in the org repo). id-web signs in and sets it; this site reads it, refreshes it and sends its access token to the backend. Off until `ID_URL`, `ID_API_URL` and `SESSION_SECRET` are set: then everything but `/robots.txt` and `/health/*` needs a person with the `tailor` role, and `/api` sends their token. Without them (local work against the mock) pages and `/api` work as nobody, nothing redirects and `/auth/*` answers 404.

- **The cookie.** `__Secure-nl_session` on the registered domain (`nl_session` with no Domain on plain http): tokens sealed with AES-256-GCM under `SESSION_SECRET`, `HttpOnly`, `SameSite=Lax`, 30 days.
- **No sign-in here.** The person signs in elsewhere on the platform; this site never offers it.
- **Fresh tokens.** With less than 60 s left on the access token, `src/proxy.ts` refreshes it before the page renders (any request with the cookie, a prefetch or a router fetch too, because the page calls the backend with it) and rewrites the cookie, in the request too, so the page already sends the new token. The `/api` route does the same for the browser's calls. A refused refresh drops the cookie.
- **Who.** A page visit asks id-api `GET /api/v1/me` (1 s) for the name in the header and whether the session still stands; nothing else asks it.
- **Only the `tailor` role.** `src/proxy.ts`, before anything renders and after its refresh: no session, or an access token without `tailor` in `roles` (read from the payload without checking the signature, `src/lib/session/claims.ts`: only id-web can seal the cookie) → 307 to `HOME_URL` with no body, the session cookie kept. `/api/*` answers the same callers 404 and never calls the API. `src/app/(private)/layout.tsx` also asks the backend `GET /api/v1/me` (`{ userId, allowed }`) and sends anyone it refuses to `HOME_URL`. The backend verifies the token and the role on every call itself (`docs/auth.md`).
- **`POST /auth/sign-out`** ends the session at id-api and expires the cookie: signed out of every site in this browser.

## Profile

`/profile` is the profile document as a form. The document has 15 sections (`person`, `career`, `employments`, `cases`, `skills`, `education`, `languages`, `summary`, `story`, `applicationFacts`, `answers`, `voice`, `settings`, `baseCv`, `cvRules`); the backend's schema is the contract, and the web holds no copy of it (D-180): its types come from the gateway's OpenAPI document, a save is checked by the backend, and the import checks a file by the JSON Schema the backend serves.

- **Two panes.** The section is in the address (`?section=cases`), so a reload and Back keep it. On the left the sections, each with how much it holds, a badge with the number of problems the backend found in it and a dot when it has unsaved changes (a select on a narrow screen). On the right the form of the chosen section.
- **Controls** come from `src/lib/profile/form-spec.ts`: text, multiline, number, month and date, a select for a closed list, a switch for yes/no, "not set / yes / no" for an optional yes/no, a tag input for a list of short strings, repeatable items with add, remove, move up and move down (short ones as rows, long ones as cards that open), nested lists. An optional object (the phone, a bullet quota) has a switch that adds and removes it. A removed item can be taken back from the toast for 10 seconds.
- **Case categories** are shown as the code and its name (`FE` Frontend … `AI` AI product capabilities; the names are in the catalogs under `profile.categories`).
- **Cases** are listed under the employment each belongs to and can be narrowed by text, by category (rated above 0, strongest first) and by technology. Moving a case moves it among the cases of its employment. Renaming an employment or a project takes its cases along.
- **Saving.** The bar at the bottom says whether there are unsaved changes and where, the saved version and when. Save sends the whole document with the version the edit started from (`PUT /api/profile`, `baseVersion`). Ctrl+S / ⌘S saves too. A `400` puts each issue at its field by its path, counts it in its section, opens and focuses the first one; editing a field clears its issue. Each issue has an English sentence and a machine `code` (Zod's issue code or the backend's cross-check): `src/lib/profile/issue-text.ts` takes the family of the problem from the code and its numbers and names from the sentence, says it in the reader's language, and shows what it does not recognize as it came (a general text when the code says enough). Without a code the sentence alone decides. A `409` says the profile was changed elsewhere, which version is saved now (`currentVersion`), and offers to load the newer version (or to export the changes first). Leaving the page with unsaved changes asks first.
- **Versions.** Every save keeps a copy. The list opens any of them in the form, read only; "Restore this version" puts it into the form as unsaved changes.
- **Base CV** (D-162, D-176, D-179): its own section. "Upload .tex or PDF" (2 MiB; a `.tex` keeps the summary's bold) sends the file to `POST /api/profile/base-cv/import` (multipart; the proxy takes 2 MiB for this route, `LARGE_BODIES`) and shows what it gave before anything changes: the title, how many jobs and skill rows, the cases found (and how many are worded differently: the CV prints the case's text), warnings, and the bullets that are no case yet, each to take as a new case or leave out (left out, it leaves the base CV too). "Put into the form" fills the section; Save keeps it. The section edits the title, stack line, summary, the jobs in CV order each with its cases in bullet order (moved, taken out, added from that job's cases) and the skill rows; the master CV PDF of the saved profile and its preview as text (`GET /api/profile/base-cv/preview`) are beside them. A renamed employment or case id is followed by the base CV.
- **CV rules** (D-163): the person's rules in words (the CV prompt's rules, how the title is chosen, how skill rows are built), whether the last page is filled, and the number of pages (`settings.maxPages`, shown here). Before the first save they start from the backend's defaults, read from `GET /api/profile/schema`.
- **Import and export.** Import takes a JSON file or pasted text (the document itself or what `GET /profile` answers), shows section by section what would change, and loads it as unsaved changes: sections of the file replace the form's, sections it does not have stay. The backend validates on save; what it would refuse is announced before loading. Export saves the document of the form as `tailor-profile-v<version>.json`.
- **Master CV.** The backend builds the saved profile into a PDF through tailor-tex (no vacancy, up to about a minute); the browser saves it under the name the backend gives. `404`: nothing saved yet; `422`: the profile does not make a CV; `503`: the PDF tool is busy, try again.
- **Before the first save** the form holds a blank document with every section, and Import is at hand.

## Vacancies

`/vacancies` is the base; `/vacancies/add` adds to it; `/vacancies/<id>` is one vacancy.

- **Adding.** Links (one per line, up to 200; a line that is not a link is named and left out), the text of one vacancy (with its link, if any: the text wins over the page). The quick bar on the base adds one link or text. Each intake is a run: its id is in the address (`?run=`), so a reload, Back and a shared link show it again, and earlier runs are listed beside the form.
- **Progress.** Three steps (reading, parsing, base) with counts, and each item with its stage: queued → read → parsed → in the base, or needs text (the page could not be read: why, in the reader's language), not parsed (retry), duplicate (a link to the vacancy it repeats). The run is polled every 1.5 s while anything in it moves and not after. "Paste text" opens a dialog for an item that needs one; "Read again" and "Parse again" retry.
- **The base.** Open vacancies, newest first, 30 at a time ("Show more", by the API's cursor). Filters: state, role, format, main technology and tags (toggle buttons with counts; tags must all match), location, kind, AI in the requirements, duplicates, and a text search. They live in the address (`/vacancies?role=backend,ai&q=payments`, the API's own names), so Back undoes them and a link shares them. On a phone they fold into a "Filters" disclosure with the number set.
- **The card.** Company, title, role and main technology, format and place, salary, seniority, employment type, language, the link of the posting, close / reopen. The requirements as a table (a list on a phone): what, how much it matters (must / the work / a plus), categories (the codes of the profile, spelled out under the table), technologies and the posting's own words; requirements whose quote the parser did not find in the text are listed after the others, marked, as left out. Skills split into technologies and keywords (required filled, a plus outlined). How to apply (the form's fields, or the channels), tags (links into the filtered base), AI in the requirements and whether it is an AI role, with the parser's reason, the company, the raw text (folded), how it was parsed (model, prompt version, quotes kept, skills respelled or merged), versions (an older one opens read only, `?version=N`) and linked duplicates.

## Applications

`/pool` is the person's pool: the vacancies they took from the base, one application each; `/pool/<id>` is one application; its other parts, linked under the title, are the funnel, interviews, mail tasks, links waiting for a text and settings. The owner's sheets are imported by one-off scripts outside the app, through its API (D-166).

- **The pool.** Counts per status on top (toggles), and filters beside the list: group A–D, priority, fit (strong, partial, weak, not matched), whether the base CV covers the must requirements, flags (red flags, something to check, none), and whether the vacancy is in the base, still awaited, or the row repeats another; a text search over the title, company, notes and skills. Each count is among what the other filters select. Sorting: the queue (group, then priority, the API's order), priority, newest, best fit. Everything is in the address (`/pool?status=new&group=A&sort=fit`). Ticking rows opens a bar that changes their status at once (each change with its `baseRevision`; a row changed elsewhere stays ticked and is reported). The whole pool is read once (pages of 200) and narrowed in the browser: the API filters by status, group, fit and text only and has no counts.
- **«В отклики».** A row of the base and the card take the vacancy into the pool; when it is there they link to its application.
- **An application.** The vacancy (a link to its card and to the posting), status, group, priority and notes (saved together, with `baseRevision`; a change made elsewhere is a 409 that asks to reload), the history in words, earlier applications to the same company (at or past "applied") and the rows that repeat it. The match: fit and the share of must requirements closed, the summary, the group Tailor suggests (its rule) next to the one set and the model's own (one click sets the suggested group), whether the base CV covers the musts and what it lacks, flags (red, or "to check") with the posting's words, missing skills, and every requirement with its coverage, the cases that close it (title and employment from the profile, a link to the profile's cases), why, and whether the base CV prints it; then the versions (prompt, format, model, profile, vacancy). "Match again" starts a new match (`force`); the page follows it until it lands.
- **The CV.** On an application with a finished match, "Make the CV" asks the backend for a tailored CV (`POST /api/pool/<id>/cv`); the block follows the version through queued → writing → checking (every bullet against its case) → fitting the pages (polled every 2–3 s while one moves) and ends with it ready or failed, with the reason in the reader's language. Without a vacancy or a match the button is off and says why. The newest ready version is shown as its PDF in a frame (the browser's own viewer, `?inline=1` on this site's `/api` route; on a phone, page 1 as an image, `preview.png`, that opens the PDF), with its title, when it was made and its pages, the public link for employers (always the newest ready version; copy, open), the download and the file name. "How it was checked and fitted" opens the version's report: the bullets checked and in how many rounds, each flagged one (by case title) with what was wrong and whether it was rewritten or printed as the case's own text; the builds, how full the last page is, the spare cases added. Every version is listed with what it was made from (profile, vacancy and prompt versions, the current or an older match) and can be shown or downloaded; two versions are compared by text (line by line from `/text`: what went, what came, long unchanged stretches folded) or by their plans (title, versions, match, pages, the vacancy's skills, the cases per employment by title from the profile). A case of the match links to that case in the profile (`/profile?section=cases&case=<id>` opens and focuses it).
- **CVs in the pool.** Each row carries its newest CV version (`cv` on the list): a badge with its stage, and a "CV" filter (has a ready CV / not). For ticked rows, "Make N CVs" (rows without a vacancy or a match are skipped and counted; two requests at a time, the backend queues them); while a row's CV moves the pool is read again every 5 s. When the CV service did not answer the list says so.
- **The materials** (the API calls them a pack; the copy never does, D-159). The first block of an application: one place to apply from (`/api/pool/<id>/pack`, `…/packs`). "Make the materials" (again) follows it through queued → writing → checking. Where to apply (the form Tailor read, as a link, and the channels the posting names: e-mail, Telegram, a link), the CV link the texts carry (copy), what the claim check flagged and any warnings. Two parts, kept in the address (`?pack=texts`): the form, every question in the form's order with Tailor's answer and where it came from (the profile, your facts, your answers bank, written for this vacancy), each to copy, edit in place (an empty text restores Tailor's), and, once edited, to keep in the answers bank (under its kind of question; asked when Tailor knows none); "Copy all for this form" puts every answered question on the clipboard. What only the person can give says so: consent, EEO questions (Tailor declines them), an address, a question nothing answers, and a fact the profile lacks (salary, work authorization, notice, start date, relocation, work format, languages), which links to its field in the profile (`/profile?section=applicationFacts&field=<path>`). Uploads: the CV PDF and the cover letter PDF. The texts: the cover letter (and its PDF, with your edits), the e-mail (subject and text; "Open in your mail app" as a `mailto:` link to the posting's address, if it has one), Telegram and LinkedIn with their lengths against 600 (the link aside) and 300 characters; each to copy and to edit.
- **Old rules** (D-175). A part built by rules older than today's (the vacancy's parse, the match, the CV, the materials: `stale` of a row and of an application) is marked "Old rules" on Today's rows, the pool's rows (with a "Rules" filter), the application's blocks, each CV version (`stale` of a CV) and the vacancy card (`parse.stale`). Nothing is rebuilt by itself: the application offers "Rebuild by today's rules" (`POST /api/pool/<id>/rebuild`), the pool's bar "Rebuild N" for the ticked rows (`POST /api/pool/rebuild`, 100 a request, only the stale parts); what was started, what waits for a new match or CV, what was skipped and why (sent, nothing stale, no vacancy) and what failed is said in words. A sent application (applied or later) is never rebuilt: its page says so and offers no button.
- **Today** (`/today`, the start screen). Dates and times are in the zone of the settings. "Apply today": the tracker's list in triage order (group A first, then priority, then fit), the whole queue: there are no daily limits (D-158); above it how many went out today, below it how many more are in the queue and how many have no group yet (a link to them in the pool). Each row says what of it is ready (D-159): the CV, the form answers and the letters of the materials, each ready, in progress, none or failed (`readiness` of the row; read again every 5 s while a part is being made); the title leads to the application, "Open the materials" (`/pool/<id>#pack-title`) shows only once the CV is built, and "Mark applied", which sets the status with the current time and offers "Undo" for 10 s (the previous status back, with the new revision). "No answer?": applications at applied or further with nothing new for the follow-up days and no interview ahead; "I followed up" starts the count again (`POST /api/pool/<id>/follow-up`), or the status is set in place; Tailor never changes it itself. Interviews today and tomorrow (time in the zone, a link to the application), open mail tasks (done in one click, the mail's link), and how many links wait for a text (a link to them). What a service did not answer is said.
- **The funnel** (`/pool/funnel`). Weeks Monday to Sunday in the zone: the totals since the first week, the three conversions (application → HR, HR → tech, tech passed) as meters against their goals (below the goal: amber, an arrow and the words), applications per week as a column chart (the current and the largest week labelled; a week the sheet recorded is grey and says so; a tooltip on hover and focus) and the full table (the sheet's figure next to Tailor's where both exist and differ); the sheet's estimate of months before Tailor is a period of its own, apart from the weeks and the total.
- **Interviews** (`/pool/interviews`): upcoming and past, each with its stage, result, where it went wrong, why they said no and the next step. On an application they are added and edited (day, start and end, the zone they were agreed in, stage, result, the three notes, as the sheet «Собеседования» held them); the backend moves the application's status on when an interview is ahead of it, and the dialog says so.
- **Mail tasks** (`/pool/tasks`, open or all, `?show=all`): tests, video interviews, forms from mail, with the kind, the dates (overdue in red), the mail's link; on an application or standalone with a company; added, edited, done, reopened.
- **Needs text** (`/pool/needs-text`): the links the reader could not open, the ones an application waits on first, with why and when; "Paste the text" opens the same dialog as adding and sends the text to the link's raw item.
- **Settings** (`/pool/settings`): the zone, the days before "No answer?" (1–90), and the goals in percent (no daily limits, D-158); only what changed is sent.
- **«Разобрать заново»** on the card starts a new parse of the vacancy's newest text and follows it through its raw item; the card is read again when it ends.

## Request limits and time budgets

From the [service runtime contract](https://github.com/nick-lukashik/.github/blob/master/docs/service-contract.md) (Request size, Time budgets).

| Limit | Value | Where | Answer |
|---|---|---|---|
| Request body through `/api` | 1 MiB | `MAX_BODY_BYTES` in `src/lib/http/body-limit.ts` | `413` |
| Reading that body | 10 s from the start of the request | `API_BODY_TIMEOUT_MS` | `408` |
| The API call | 10 s from the start of the request | `API_REQUEST_TIMEOUT_MS` (also for server-side calls) | `504` |
| The API call for a PDF it builds (`GET /api/profile/cv.pdf`) | 70 s, above the gateway's 68 s | `API_RENDER_TIMEOUT_MS`, routes in `SLOW_ROUTES` of the proxy | `504` |
| API unreachable | | | `503` |
| Browser client (`browserApi`) | 12 s | `src/lib/api/client.ts` | `UNAVAILABLE` |
| The browser's request for the master CV | 75 s | `master-cv-button.tsx` | a toast |

All answers carry the contract error body (`{ code, message, requestId }`; `VALIDATION_FAILED` for 4xx, `INTERNAL` for 5xx).

- A `Content-Length` over the cap is rejected before anything is read. Without one (chunked), the body runs through a counting `TransformStream` that errors on the first byte past 1 MiB.
- Both deadlines start when the handler starts, so a slow body cannot borrow time from the API call. The client going away aborts the API call too.
- The bounded body is buffered and then sent, rather than streamed to the API (`duplex: 'half'`): the API (body parser) needs the whole body before it can answer anyway, and buffering means the API never sees a partial or oversized body and a slow client never holds an API connection or uses up the API's own 10 s budget. At most 1 MiB per request is held in memory.
- What is left of a rejected body is read and discarded for up to 2 s, so the client gets the `413`/`408` instead of a connection reset; after that the connection is closed.
- The contract puts the same 1 MiB cap at the edge too (Traefik `body-limit` middleware, gitops); the proxy's own cap also holds in local runs and for anything that bypasses Traefik.

## Health semantics

| Probe | Answers | Body |
|---|---|---|
| `GET /health/live` | `200` while the process answers; reads no dependency | `{ status: 'ok', version }` |
| `GET /health/ready` | `200` when this server can render (it answered, its config parsed) | `{ status: 'ok' \| 'degraded', version, checks: { api: 'ok' \| 'down' } }` |

Readiness reports the API but does not require it (contract, kind web): with the API down, every web pod stays in the load balancer, pages that need no API keep working, and pages that need it show their own error state (the profile shows an error with a retry button). Taking the web out of rotation would turn an API outage into a whole-site outage. The API check has a 2 s timeout, below the probe's 3 s. Both probes return `x-app-version`, which the post-deploy smoke check waits for. The Docker `HEALTHCHECK` uses `/health/ready` with the same meaning.

## Adding a page

1. `src/app/<path>/page.tsx`, a Server Component.
2. Text in `src/i18n/messages/en.json` and `ru.json` (same keys; a test checks it).
3. `generateMetadata` returns only `title` and `description` through `getTranslations`. The root layout adds canonical, hreflang and Open Graph.
4. There are no public pages: the proxy lets in only the `tailor` role, and every page is noindex.
5. Test: e2e in `e2e/`, with an axe check if it has new UI.

## Adding a request

1. The API's OpenAPI document changed: `pnpm api:types ../tailor-api-gateway/openapi.json` (or `OPENAPI_URL=<url> pnpm api:types` against a running gateway) keeps it as `e2e/mock-api/openapi.json` and regenerates the types; then update the mock where it serves the change.
2. Response type in `src/lib/api/types.ts` (by path and status from `schema.d.ts`).
3. In `src/lib/api/<resource>.ts`: endpoint (`api.request<T>(`${api.prefix}/<route>`)`), keys (`xxxKeys`), options (`queryOptions`), client as the first argument. A new first path segment also goes into `UPSTREAM_ROUTES` of `src/app/api/[...path]/route.ts`.
4. Server: `await getServerQueryClient().query(xxxQueries.one(await serverApi())).catch(...)` and `HydrationBoundary`. Client: `useQuery(xxxQueries.one(browserApi))`.
5. Mutation: `useMutation` with `mutationKey`, then `invalidateQueries` on the resource keys after success.

A new field of the profile: AGENTS.md, "Conventions".

## Environment variables

| Variable | Default | Read |
|---|---|---|
| `API_URL` | `http://localhost:4001` | at startup; `tailor-api-gateway`, the one backend of the web (its routes are under `/api/v1`). It replaces `PROFILE_API_URL`, which is no longer read |
| `API_REQUEST_TIMEOUT_MS` | `10000` | at startup; every API call (server-side and the `/api` proxy) |
| `API_BODY_TIMEOUT_MS` | `10000` | at startup; reading a body the `/api` proxy forwards |
| `API_RENDER_TIMEOUT_MS` | `70000` | at startup; the `/api` proxy's call for the PDF the backend builds (the master CV) |
| `ID_URL` | none | at startup; id-web's public origin (`https://id.nick-lukashik.com`): the header's account link |
| `ID_API_URL` | none | at startup; id-api in the cluster (`http://id-api.prod.svc`): refresh, `me`, sign-out |
| `SESSION_SECRET` | none | at startup; key of the shared session cookie, 32+ characters, the same on every site under the domain (secret `web-session`). Without all three: no accounts (local work with the mock) |
| `SITE_URL` | `http://localhost:3000` | at startup |
| `HOME_URL` | `https://nick-lukashik.com` | at startup; the platform's landing, where anyone without access is redirected (accounts on only) |
| `APP_VERSION` | `dev` | at startup (`x-app-version` header) |
| `LOG_LEVEL` | `info` | at startup |
| `GTM_ID` | none | per request; Google Tag Manager container (`GTM-ABC1234`). Unset: no tag manager, and the CSP stays on this origin. It loads on every visit. The banner says so until "OK", which sets `nl_consent=true` for a year on the whole domain and does nothing else |
| `OPENAPI_URL` | none: only regenerate from `e2e/mock-api/openapi.json` | by `pnpm api:types` only |

## Docker

```bash
docker build --build-arg APP_VERSION=$(git rev-parse HEAD) -t tailor-web .
docker run --rm -p 3000:3000 -e API_URL=http://host.docker.internal:4001 \
  -e SITE_URL=http://localhost:3000 tailor-web
# as in Kubernetes: read-only root filesystem, no capabilities
docker run --rm -p 3000:3000 --read-only --tmpfs /tmp --tmpfs /app/.next/cache \
  --cap-drop ALL --security-opt no-new-privileges --user 10001:10001 \
  -e API_URL=http://host.docker.internal:4001 tailor-web
```

Stages: `base` (Node image) → `deps` (pnpm, `pnpm install` with a cache mount) → `build` (`pnpm build`) → `runtime` (standalone output only). `APP_VERSION` is the only build arg: nothing environment-specific is baked in, so one image runs on stage and prod. App files are owned by root, the app runs as uid `10001` and may write only `/tmp` and `.next/cache` (mode `1777`, so a `--tmpfs` there is writable too). `HEALTHCHECK` runs `healthcheck.mjs` against `/health/ready`; Kubernetes ignores it and uses its probes. `node server.js` is PID 1 and exits on `SIGTERM` after in-flight requests finish.

## Dependency updates

Versions are pinned exactly. [Renovate](https://docs.renovatebot.com/) (`renovate.json`) opens PRs on Monday early morning (`Asia/Tbilisi`): one PR for all non-major updates, one per major, weekly lockfile maintenance. It covers npm packages, `packageManager`, `.node-version`, the Dockerfile base image tag, GitHub Actions (pinned by digest) and the `pnpm dlx` pins in `scripts/api-types.mjs`. Releases younger than 3 days are skipped, the same as pnpm's `minimumReleaseAge` in `pnpm-workspace.yaml`. Renovate needs the [Renovate GitHub app](https://github.com/apps/renovate) installed on the organization (or this repository). Check the config with `pnpm dlx --package renovate renovate-config-validator --strict`.

## CI

`.github/workflows/ci.yml` calls the org reusable workflows from `nick-lukashik/.github` by the moving major tag `@v1`:

- job `ci`: `build.yml@v1` with `kind: web`. It runs `pnpm verify`, then `pnpm test:e2e` on that same build (the mock API, plus servers of the same build with `GTM_ID`, one whose API is down, and one with accounts on against `e2e/mock-id.mjs`), then builds the image; on `master` it pushes it to GHCR. The required check is `ci / verify`.
- job `deploy`: on `master`, when an image was pushed: `deploy-pr.yml@v1` opens the gitops PR with the new digest; the owner's merge is the deploy.

## Deploy

The image follows the [service runtime contract](https://github.com/nick-lukashik/.github/blob/master/docs/service-contract.md) (kind **web**).

- gitops `apps/tailor-web/prod`: `components/service`, `components/web`, `components/subdomain` (`tailor`), the image by digest.
- ConfigMap `tailor-web-config`: `API_URL=http://tailor-api-gateway.prod.svc` (it replaces `PROFILE_API_URL`, which is no longer read), `SITE_URL` derived from the host (`https://tailor.<domain>`), `ID_URL`, `ID_API_URL` (`HOME_URL` defaults to prod's landing); `SESSION_SECRET` from the SealedSecret `web-session` (`components/web`); egress to id-api and to tailor-api-gateway (`api-client`; the web no longer calls tailor-api-profile itself). The smoke check follows redirects: `/` ends on the landing, so `/robots.txt` is the path that answers 200 from this site itself. tailor-api-gateway lists tailor-web as its caller in its own folder.
- Probes: `/health/live` and `/health/ready` (reports the API, does not require it). Both return `x-app-version`, which the post-deploy smoke check waits for.

## Limitations

- The CV's PDF route answers as a download; for the frame the `/api` route turns it into `inline` (`?inline=1`), and only that route may be framed, by this site (`X-Frame-Options: SAMEORIGIN`, CSP `frame-src 'self'`).
- The pool is read in pages of 100, not the API's 200: with 200 the API gave the CV of only the first 100 rows of a page (stand, step 1.5).
- A validation issue's code names only the family of the problem (`too_small` covers an empty field, a short text and a short list): the exact kind and its numbers still come from the English sentence, so a reworded sentence falls back to a general text for its code, or to the backend's text.
- The pool is read whole and filtered in the browser: the API filters by status, group, fit and text only (no priority, base CV or flags) and gives no counts per value. Fine for a person's pool (hundreds of rows; at most 2000 are read).
- The mock checks a save by the contract's JSON Schema (`src/lib/profile/json-schema.ts`) and plays the profile service's checks across sections (`e2e/mock-api/profile-checks.ts`); it words problems as the service does, but only the real service is the authority.
- The day's list asks for 50 rows (`limit=50`); the rest is counted as more in the queue.
- The funnel's chart shows applications only; the other figures are in the table and the totals.
- One OG image, in English: link previews arrive without the locale cookie.
- `openapi-typescript` 7 does not work with TypeScript 7 (no JS API), so `pnpm api:types` runs it through `pnpm dlx` with TypeScript 5.9; the versions are pinned in `scripts/api-types.mjs`.
