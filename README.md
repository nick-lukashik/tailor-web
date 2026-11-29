# tailor-web

The site of Tailor on `tailor.<domain>`: a CV and a cover letter for each vacancy. Open only to people whose id-api token carries the `tailor` role; anyone else is redirected to the platform's landing and sees nothing of it.

Tailor is being rewritten from scratch, screen by screen. This is step 1.1: a new design (the platform's UI kit `@nick-lukashik/ui`, "Mono Brutal") and one screen, **Profile**. The screens of the old version (applications, vacancy intake, the JSON editor of the profile) are gone and come back as new screens in the next steps; `/` leads to `/profile`. The backend of this step is [`tailor-api-profile`](https://github.com/nick-lukashik/tailor-api-profile) (a copy of its OpenAPI document is `e2e/mock-api/openapi.json`; the bundled mock serves the same contract for development and tests).

Created from [`next-starter`](https://github.com/nick-lukashik/next-starter) (`.template-version`) plus the API part of [`next-example`](https://github.com/nick-lukashik/next-example) (the `/api` proxy, TanStack Query, the typed client, toasts).

## What is inside

- Next.js 16.4 (App Router, `output: 'standalone'`, React Compiler, typed routes), React 19.3, TypeScript 7 strict, Node 26, pnpm 12.
- UI: `@nick-lukashik/ui` 0.3 (shadcn/ui on radix-ui, restyled): black and white, square corners, 1px lines, one green for "live" and focus, Martian Mono and Sofia Sans Extra Condensed. One dark theme. AA contrast, checked by axe.
- TanStack Query 5: the profile is read on the server and handed to the editor through `HydrationBoundary`.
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
pnpm mock:api           # terminal 1: mock API on :4000 (one invented profile, saved three times)
pnpm dev                # terminal 2: http://localhost:3000
```

Without `ID_URL`, `ID_API_URL` and `SESSION_SECRET` the site has no accounts: pages and `/api` work as nobody, which is what the mock and a backend in its "open" access mode expect. To use the real backend, run `tailor-api-profile` (its README, "Getting started") on `:4000` instead of the mock. Production build locally: `pnpm build && pnpm start` (the same `server.js` as in the container).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | dev server on `:3000` |
| `pnpm build` / `pnpm start` | standalone build and running it |
| `pnpm verify` | Biome + `next typegen && tsc` + Vitest + build |
| `pnpm test:e2e` | Playwright against the build and the mock API (run `pnpm build` first; browser: `pnpm exec playwright install chromium`) |
| `pnpm test` | unit tests |
| `pnpm lint` / `pnpm format` | Biome check / fix |
| `pnpm api:types [source]` | regenerate `src/lib/api/schema.d.ts`; source is the argument, else `OPENAPI_URL`, else `e2e/mock-api/openapi.json`; `-- --check` fails if the file is stale |
| `pnpm mock:api` | mock API (`PORT`, `MOCK_DELAY_MS`) |
| `pnpm env:local` | create or update `.env.local` |

## Where things are

| What | Where |
|---|---|
| The Profile screen: loading, the editor, saving, dialogs | `src/app/(private)/profile/page.tsx`, `_components/profile-screen.tsx` |
| The editor's state (saved profile, draft, issues, open items) | `_components/editor-state.ts` |
| Which control edits which field, all 13 sections | `src/lib/profile/form-spec.ts` |
| Controls: text, number, month, select, switch, tags, repeatable items, ratings | `_components/fields.tsx`, `item-list.tsx`, `tag-input.tsx` |
| Cases by employment, with filters | `_components/cases-section.tsx` |
| Section navigation, problems, save bar, versions, import, master CV | `_components/section-nav.tsx`, `problems.tsx`, `save-bar.tsx`, `versions-sheet.tsx`, `import-dialog.tsx`, `master-cv-button.tsx` |
| The document apart from React: paths, issues, diff, import, the schema copy | `src/lib/profile/` |
| QueryClient: browser singleton, one per request on the server, devtools in dev only | `src/lib/query/`, `src/app/providers.tsx` |
| API client, errors, keys and query options | `src/lib/api/` (`client.ts`, `errors.ts`, `profile.ts`, `types.ts`) |
| Nothing is indexed (noindex everywhere, robots.txt disallows all) | `src/app/layout.tsx`, `src/app/robots.ts` |
| `/api/*` → `PROFILE_API_URL/api/v1/*` proxy with the person's token | `src/app/api/[...path]/route.ts` |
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

**The API proxy is a route handler, not `rewrites`.** `rewrites` in `next.config.ts` are evaluated at build time, which would bake the API address into the image. The route handler reads `PROFILE_API_URL` at startup (one image for every environment), forwards the request id and an allow-list of headers, enforces the body cap and deadlines below, writes a log line and answers with a contract error when the API is down. The browser talks only to its own origin: no CORS, `connect-src 'self'` in the CSP. The one exception is analytics: with `GTM_ID` set, `connect-src` also allows Google's hosts, for Tag Manager and Google Analytics only. `/api/<route>` goes to `PROFILE_API_URL/api/v1/<route>`, and only the routes of this step are exposed (`me`, `profile`; `UPSTREAM_ROUTES`). With accounts on, a write (`POST`, `PUT`, `PATCH`, `DELETE`) needs a session (else `401` without reaching the API) and must come from this site (`Origin`, or `Sec-Fetch-Site: same-origin`; else `403`). `src/proxy.ts` does not run for `/api`: for every request it matches, Next.js buffers the body (up to 10 MB) and waits for all of it before the route handler starts, which would defeat the cap and the body deadline.

**Headers to the API.** The proxy and `serverApi` forward `accept`, `accept-language`, `content-type`, `user-agent`, the request id, and `x-forwarded-for` set to the one address in `x-real-ip` (written by Traefik's `real-ip` middleware, so the API's per-client rate limit still sees the visitor). Everything else is dropped, `authorization`, `cookie`, the client's `x-forwarded-*` and `x-user-*` included. The one identity header is `authorization: Bearer <access token>`, built by this server from the session cookie: [docs/auth.md](docs/auth.md).

**Data.** Query options take the client as the first argument: Server Components pass `await serverApi()` (straight to `PROFILE_API_URL`), client components pass `browserApi` (through `/api`). Same key, same cache.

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

`/profile` is the profile document as a form. The document has 13 sections (`person`, `career`, `employments`, `cases`, `skills`, `education`, `languages`, `summary`, `story`, `applicationFacts`, `answers`, `voice`, `settings`); the backend's schema is the contract, and a copy of it lives in `src/lib/profile/schema.ts`.

- **Two panes.** The section is in the address (`?section=cases`), so a reload and Back keep it. On the left the sections, each with how much it holds, a badge with the number of problems the backend found in it and a dot when it has unsaved changes (a select on a narrow screen). On the right the form of the chosen section.
- **Controls** come from `src/lib/profile/form-spec.ts`: text, multiline, number, month and date, a select for a closed list, a switch for yes/no, "not set / yes / no" for an optional yes/no, a tag input for a list of short strings, repeatable items with add, remove, move up and move down (short ones as rows, long ones as cards that open), nested lists. An optional object (the phone, a bullet quota) has a switch that adds and removes it. A removed item can be taken back from the toast for 10 seconds.
- **Case categories** are shown as the code and its name (`FE` Frontend … `AI` AI product capabilities; the names are in the catalogs under `profile.categories`).
- **Cases** are listed under the employment each belongs to and can be narrowed by text, by category (rated above 0, strongest first) and by technology. Moving a case moves it among the cases of its employment. Renaming an employment or a project takes its cases along.
- **Saving.** The bar at the bottom says whether there are unsaved changes and where, the saved version and when. Save sends the whole document with the version the edit started from (`PUT /api/profile`, `baseVersion`). Ctrl+S / ⌘S saves too. A `400` puts each issue at its field by its path, counts it in its section, opens and focuses the first one; editing a field clears its issue. The backend sends English sentences without codes: `src/lib/profile/issue-text.ts` recognizes them by shape and says them in the reader's language, and shows what it does not recognize as it came. A `409` says the profile was changed elsewhere, which version is saved now (`currentVersion`), and offers to load the newer version (or to export the changes first). Leaving the page with unsaved changes asks first.
- **Versions.** Every save keeps a copy. The list opens any of them in the form, read only; "Restore this version" puts it into the form as unsaved changes.
- **Import and export.** Import takes a JSON file or pasted text (the document itself or what `GET /profile` answers), shows section by section what would change, and loads it as unsaved changes: sections of the file replace the form's, sections it does not have stay. The backend validates on save; what it would refuse is announced before loading. Export saves the document of the form as `tailor-profile-v<version>.json`.
- **Master CV.** The backend builds the saved profile into a PDF through tailor-tex (no vacancy, up to about a minute); the browser saves it under the name the backend gives. `404`: nothing saved yet; `422`: the profile does not make a CV; `503`: the PDF tool is busy, try again.
- **Before the first save** the form holds a blank document with every section, and Import is at hand.

## Request limits and time budgets

From the [service runtime contract](https://github.com/nick-lukashik/.github/blob/master/docs/service-contract.md) (Request size, Time budgets).

| Limit | Value | Where | Answer |
|---|---|---|---|
| Request body through `/api` | 1 MiB | `MAX_BODY_BYTES` in `src/lib/http/body-limit.ts` | `413` |
| Reading that body | 10 s from the start of the request | `API_BODY_TIMEOUT_MS` | `408` |
| The API call | 10 s from the start of the request | `API_REQUEST_TIMEOUT_MS` (also for server-side calls) | `504` |
| The API call for a PDF it builds (`GET /api/profile/cv.pdf`) | 70 s, above the backend's 65 s | `API_RENDER_TIMEOUT_MS`, routes in `RENDER_ROUTES` of the proxy | `504` |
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

1. The API's OpenAPI document changed: copy it to `e2e/mock-api/openapi.json` (and update the mock), then `pnpm api:types` (or `OPENAPI_URL=<url> pnpm api:types` against a running API).
2. Response type in `src/lib/api/types.ts` (by path and status from `schema.d.ts`).
3. In `src/lib/api/<resource>.ts`: endpoint (`api.request<T>(`${api.prefix}/<route>`)`), keys (`xxxKeys`), options (`queryOptions`), client as the first argument. A new first path segment also goes into `UPSTREAM_ROUTES` of `src/app/api/[...path]/route.ts`.
4. Server: `await getServerQueryClient().query(xxxQueries.one(await serverApi())).catch(...)` and `HydrationBoundary`. Client: `useQuery(xxxQueries.one(browserApi))`.
5. Mutation: `useMutation` with `mutationKey`, then `invalidateQueries` on the resource keys after success.

A new field of the profile: AGENTS.md, "Conventions".

## Environment variables

| Variable | Default | Read |
|---|---|---|
| `PROFILE_API_URL` | `http://localhost:4000` | at startup; `tailor-api-profile` in the cluster (its routes are under `/api/v1`) |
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
| `OPENAPI_URL` | `e2e/mock-api/openapi.json` | by `pnpm api:types` only |

## Docker

```bash
docker build --build-arg APP_VERSION=$(git rev-parse HEAD) -t tailor-web .
docker run --rm -p 3000:3000 -e PROFILE_API_URL=http://host.docker.internal:4000 \
  -e SITE_URL=http://localhost:3000 tailor-web
# as in Kubernetes: read-only root filesystem, no capabilities
docker run --rm -p 3000:3000 --read-only --tmpfs /tmp --tmpfs /app/.next/cache \
  --cap-drop ALL --security-opt no-new-privileges --user 10001:10001 \
  -e PROFILE_API_URL=http://host.docker.internal:4000 tailor-web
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
- ConfigMap `tailor-web-config`: `PROFILE_API_URL=http://tailor-api-profile.prod.svc` (it replaces `API_URL`, which is no longer read), `SITE_URL` derived from the host (`https://tailor.<domain>`), `ID_URL`, `ID_API_URL` (`HOME_URL` defaults to prod's landing); `SESSION_SECRET` from the SealedSecret `web-session` (`components/web`); egress to id-api and to tailor-api-profile (`api-client`). The smoke check follows redirects: `/` ends on the landing, so `/robots.txt` is the path that answers 200 from this site itself. tailor-api-profile lists tailor-web as its caller in its own folder.
- Probes: `/health/live` and `/health/ready` (reports the API, does not require it). Both return `x-app-version`, which the post-deploy smoke check waits for.

## Limitations

- One screen. Vacancies, applications and generation are not in this version.
- The backend's validation messages carry no code: they are recognized by their English wording, so a reworded message falls back to the backend's text until `issue-text.ts` learns it.
- The schema copy in `src/lib/profile/schema.ts` is kept in step with the backend by hand; the form follows the copy (a unit test), and the copy only decides what the import preview says, never whether a save goes.
- One OG image, in English: link previews arrive without the locale cookie.
- `openapi-typescript` 7 does not work with TypeScript 7 (no JS API), so `pnpm api:types` runs it through `pnpm dlx` with TypeScript 5.9; the versions are pinned in `scripts/api-types.mjs`.
