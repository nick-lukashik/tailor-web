<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# tailor-web: rules for agents

The site of Tailor on `tailor.<domain>` (a CV and a cover letter for each vacancy), rewritten from scratch screen by screen. Now it has four screens: **Today** (`/today`, the start screen: what to apply to with what of each is ready (no daily limits), applications with no answer, interviews, mail tasks, links waiting for a text), **Profile** (the person's profile as a form, its versions, JSON import and export, the master CV as a PDF), **Vacancies** (adding them with each one's progress, the base with filters, the vacancy card, a new parse) and **Applications** (`/pool`: the person's pool with counts, filters, a bulk status change and bulk CVs, an application with its materials (the API's pack), its CV versions and its match, its interviews and mail tasks; the parts: the funnel, interviews, mail tasks, links waiting for a text, the tracker's settings). Created from `next-starter` plus the API part of `next-example`: Next.js 16.4 (App Router, `output: 'standalone'`, React Compiler, typed routes), React 19.3, TypeScript 7 (strict), Node 26, pnpm 12, TanStack Query 5, next-intl 4 (EN/RU, no locale in the URL), Zod 4, Tailwind 4, the platform's UI kit `@nick-lukashik/ui` ("Mono Brutal", one dark theme), Pino, Biome, Vitest 5, Playwright 1.65 + axe. Backend: `tailor-api-gateway`, the web's one entry (it passes the profile routes to tailor-api-profile and serves the vacancy routes from the services behind it; its OpenAPI document copied to `e2e/mock-api/openapi.json`); the bundled mock serves the same contract for development and tests. Sign-in through `id` (the shared session cookie, as `landing-web`); everything but `/robots.txt` and `/health/*` needs a signed-in person whose access token carries the `tailor` role; anyone else gets a bare 307 to the platform's landing (`HOME_URL`) and `/api` a 404.

## Library rules

Read a library's file before working with it. The first line of each file names its source.

| File | Library |
|---|---|
| [.claude/rules/nextjs.md](.claude/rules/nextjs.md) | Next.js: docs in `node_modules/next/dist/docs/`, proxy, CSP, metadata |
| [.claude/rules/react.md](.claude/rules/react.md) | React 19 and React Compiler |
| [.claude/rules/tanstack-query.md](.claude/rules/tanstack-query.md) | TanStack Query: clients, keys, hydration, mutations |
| [.claude/rules/next-intl.md](.claude/rules/next-intl.md) | next-intl without i18n routing |
| [.claude/rules/zod.md](.claude/rules/zod.md) | Zod 4: env, validation at boundaries |
| [.claude/rules/tailwindcss.md](.claude/rules/tailwindcss.md) | Tailwind 4: the kit's tokens, one theme |
| [.claude/rules/ui-kit.md](.claude/rules/ui-kit.md) | `@nick-lukashik/ui`: components, utilities, CSP |
| [.claude/rules/web-interface-guidelines.md](.claude/rules/web-interface-guidelines.md) | Web Interface Guidelines: interactions, forms, states, copy |
| [.claude/rules/openapi-typescript.md](.claude/rules/openapi-typescript.md) | API types from OpenAPI (`pnpm api:types`) |
| [.claude/rules/vitest.md](.claude/rules/vitest.md) | unit tests |
| [.claude/rules/playwright.md](.claude/rules/playwright.md) | e2e and axe |
| [.claude/rules/biome.md](.claude/rules/biome.md) | linter and formatter |

## Where things are

- `src/proxy.ts`: every request but `/api/*` (Next.js would buffer those bodies) gets a request id and `x-app-version`; pages also get the nonce CSP, the locale (`?lang=` > cookie > English) and `x-pathname` for metadata. With accounts on it keeps the session's access token fresh (any request with the cookie), sends anyone without a session or without the `tailor` role to `HOME_URL` (307, nothing rendered) and, on a page visit, asks id-api who the person is (`x-nl-account` for the header).
- `src/lib/session/`: the session cookie (`seal.ts`, `session.ts`, copied from landing-web), `request.ts` (the session of a Server Component's request), `claims.ts` (the `roles` claim of the access token, read without checking the signature; `TAILOR_ROLE`), `access.ts` (open / denied / allowed, from the backend's `GET /api/v1/me`).
- `src/app/`: routes. `layout.tsx` holds shared metadata, the fonts and JSON-LD; `(private)/` holds every page that needs a person (its `layout.tsx` redirects anyone the backend does not let in to `HOME_URL`, noindex); `page.tsx` only redirects to `/today`; `(private)/today/` is the day; `(private)/profile/` is the Profile screen; `(private)/vacancies/` the base, `add/` adding, `[id]/` the card; `(private)/pool/` the applications, `[id]/` one, `funnel/`, `interviews/`, `tasks/`, `needs-text/`, `settings/` its other parts; `auth/sign-out` and `auth/error` end the session; `api/[...path]/route.ts` proxies the browser to the backend (`/api/<route>` → `API_URL/api/v1/<route>`, only `me`, `profile`, `vacancies` and `pool`; the person's access token as `Authorization: Bearer`, 404 without a session with the `tailor` role, writes only from this origin, 1 MiB body cap, body and upstream deadlines (longer for the master CV PDF, `SLOW_ROUTES`), header allow-lists both ways); `health/live` and `health/ready` are the probes (ready reports the API, does not require it).
- `src/app/(private)/profile/_components/`: the screen. `profile-screen.tsx` (loading, the editor, saving, the 409 and discard dialogs; `?case=<id>` opens and focuses one case, `?field=<path>` one field), `editor-state.ts` (the reducer: the saved profile, the draft, the backend's issues, open items, the current section), `form-context.tsx`, `fields.tsx` (one control per field kind), `item-list.tsx` (repeatable items: rows and cards), `tag-input.tsx`, `cases-section.tsx` (cases by employment, with filters), `section-nav.tsx`, `problems.tsx`, `save-bar.tsx`, `versions-sheet.tsx`, `import-dialog.tsx`, `master-cv-button.tsx`, `base-cv-tools.tsx` (the base CV's upload, its review, the PDF and the preview), `case-refs.tsx` (a job's cases of the base CV, in order).
- `src/app/(private)/vacancies/`: `_components/` (the base: `vacancy-base.tsx` with the filters in the address, `vacancy-filters.tsx`, `quick-add.tsx`, `stage-badge.tsx`, `vacancy-facts.tsx`), `add/_components/` (`add-screen.tsx`, `intake-form.tsx`, `intake-progress.tsx` polled while items move, `attach-text-dialog.tsx`), `[id]/_components/` (`vacancy-card.tsx`, `requirements-table.tsx`). `src/lib/vacancies/`: `filters.ts` (address ⇄ filters) and `intake.ts` (links, stages).
- `src/app/(private)/pool/`: `_components/` (`pool-screen.tsx`: the whole pool read once, filters, counts and order from `src/lib/pool/filters.ts` in the address, the bulk status bar; `pool-badges.tsx`, `readiness.tsx`: what of a row is ready, D-159; `stale.tsx`: the "old rules" marks and the rebuild's result in words, D-175), `[id]/_components/` (`application-screen.tsx`: what the person sets, history, earlier applications; `rebuild-panel.tsx`: what was built by older rules and its rebuild; `match-view.tsx`: the match, polled while one runs; `pack-block.tsx`: the pack, made and followed, where to apply, the CV link, the form and the texts (`?pack=texts`), with `pack-form.tsx`, `pack-texts.tsx`, `pack-edit.tsx` (edit in place, restore) and `copy-button.tsx`; `cv-block.tsx`: the CV, made, followed, shown in a frame (an image on phones), its versions, with `cv-report.tsx` (the check and the fit) and `cv-compare.tsx` (by text or by plan); `profile-names.ts`: case and employment names from the profile); the parts' navigation and frame `_components/pool-nav.tsx`, `pool-part.tsx`; the agenda's shared bits `_components/agenda-bits.tsx` (names, dates, times in the person's zone, stage and result badges), `form-bits.tsx`, `interview-dialog.tsx`, `task-dialog.tsx`, `use-person-day.ts`; an application's interviews and tasks `[id]/_components/agenda-blocks.tsx`; the funnel `funnel/_components/funnel-screen.tsx` and `funnel-chart.tsx` (SVG). `src/app/(private)/today/_components/today-screen.tsx` is the day. `src/lib/agenda/`: `funnel.ts` (figures, conversions, the current week, axis ticks), `time.ts` (times in a zone, an interview's checks), `settings.ts` (the settings form ⇄ the API). `src/lib/pool/rebuild.ts`: the parts, sent statuses, batches and the summary of a rebuild. «В отклики» is `vacancies/_components/add-to-pool.tsx`; «Разобрать заново» `vacancies/[id]/_components/reparse.tsx`.
- `src/lib/profile/`: the document, apart from React. `form-spec.ts` (which control edits which field, all 15 sections), `document.ts` (sections, the blank document), `paths.ts` (dotted paths, immutable writes), `issues.ts`, `diff.ts`, `refs.ts` (cases and the base CV follow a renamed employment, project or case), `issue-text.ts` (the backend's issues in the reader's language: the issue `code` picks the family, the sentence the kind and its values), `import.ts` and `normalize.ts` (import: the defaults and the problems by the JSON Schema the backend serves, `GET /profile/schema`), `json-schema.ts` (a small JSON Schema reader: defaults and the backend's wording of problems; the mock and the unit tests run it over the contract), `base-cv.ts` (a CV file's result into the form), `download.ts`. There is no copy of the backend's schema (D-180): the types come from the gateway's OpenAPI document, the form validates by the backend's 400 issues.
- `src/lib/pack/pack.ts`: the pack apart from React (what an answer needs from the person, the profile field of a missing fact, copy all, the `mailto:` link, message lengths). `src/lib/text/line-diff.ts`: the line diff of two CV texts.
- `src/lib/api/`: typed client. `schema.d.ts` (generated, never edit), `types.ts`, `client.ts`, `errors.ts` (`ApiError`), `profile.ts`, `vacancies.ts`, `pool.ts` and `agenda.ts` (endpoints, keys, query options; the agenda's keys sit under the pool's), `server.ts` / `browser.ts` (clients for server and browser).
- `src/lib/query/`: `QueryClient`, a singleton in the browser and one per request on the server.
- `src/lib/env/`: env through Zod, `server.ts` (server only, read at startup). No `NEXT_PUBLIC_*`: one image runs on stage and prod, so nothing environment-specific is inlined at build time (`HOME_URL` is runtime env too).
- `src/lib/http/`: the proxy's body cap (`body-limit.ts`), `disposition.ts` (a download made `inline` for the CV preview) and the allow-list of request headers sent to the API (`forwarded-headers.ts`, also used by `serverApi`).
- `src/lib/security/`: CSP and static headers. `src/lib/seo/`: alternates, robots, Open Graph.
- `src/i18n/`: locales, locale resolution, next-intl config, catalogs `messages/{en,ru}.json`.
- `src/components/`: header, footer, language switch. UI components come from `@nick-lukashik/ui`; there is no `src/components/ui/`.
- `e2e/`: Playwright and `mock-api/` (the tailor-api-gateway contract: `openapi.json`, an in-memory server with test hooks, a seed of invented data; `vacancies.ts` holds the base, the intake runs and their rules, `pool.ts` the applications, their matches and CVs, `agenda.ts` the day, the funnel, interviews, mail tasks and settings, `packs.ts` the packs, `files.ts` the invented PDF and page image). `servers.ts` holds the test servers' ports and budgets.
- `docs/auth.md`: how identity passes through the proxy and its threat model.

## Conventions

- The browser calls only `/api/*` on its own origin. `API_URL` never reaches client code.
- Headers to the API come only from the allow-list in `src/lib/http/forwarded-headers.ts`, plus `authorization` built from the session (the `/api` route and `serverApi`). Never forward a client's `cookie`, `authorization`, `x-forwarded-*` or `x-user-*` (`docs/auth.md`).
- A new private page goes under `src/app/(private)/`, and its page and `generateMetadata` return early unless `mayEnter(await requestAccess())`: a page's metadata runs even when the layout redirects.
- Nothing a crawler or a link preview can see (root metadata, OG image, manifest, robots.txt) may say what Tailor is for; `e2e/seo.spec.ts` checks it.
- New API resource: type in `src/lib/api/types.ts` (from `schema.d.ts`); endpoints, keys and options in `src/lib/api/<resource>.ts`; options take the client as the first argument, and a route is `${api.prefix}/<route>`. A new first path segment also goes into `UPSTREAM_ROUTES` of the `/api` route.
- A new field of the profile: tailor-api-profile's schema first, then the gateway's `pnpm contracts:pull`, then here `pnpm api:types <gateway's openapi.json>` (it keeps the document as `e2e/mock-api/openapi.json` and regenerates `src/lib/api/schema.d.ts`), a control in `form-spec.ts`, its label (`_`), hint (`_help`) and, for a list, `_add` under `profile.fields` in both catalogs. `profile.test.ts` fails until the form covers the contract's `ProfileDocument` exactly and both catalogs name every control.
- A new screen is checked against `.claude/rules/web-interface-guidelines.md` before it is handed over.
- The backend is the source of truth for the document: Save always sends it, and what it refuses is shown at the field by the issue's path. Nothing in the browser blocks a save.
- A page exports only `title` and `description` through `generateMetadata` + `getTranslations`; the root layout sets canonical, hreflang and `og:url`.
- All text lives in `src/i18n/messages/en.json` and `ru.json` with the same keys (a unit test checks it). Write Russian copy by hand, not machine-translated.
- UI comes from `@nick-lukashik/ui`, see `.claude/rules/ui-kit.md`. One dark theme: colours are the kit's tokens, no `dark:` classes (a unit test checks it), AA contrast. No server-rendered `style={...}`: the CSP blocks inline styles.
- Server modules start with `import 'server-only'`. Read `process.env` only in `src/lib/env/` (plus `APP_VERSION`/`NODE_ENV` in the proxy and instrumentation).
- English everywhere (code, comments, docs, tests) except the product copy in `ru.json`. Comments are short and to the point.
- Code style is Biome's (`biome.json`): 4-space indent, single quotes (double in JSX), no semicolons, trailing commas, `type` over `interface`, inline `type` imports, `T[]` arrays, kebab-case file names. Run `pnpm format`.
- Dependencies are pinned to exact versions (`savePrefix: ""`); Renovate updates them (`renovate.json`).
- No secrets, real IPs or emails in files: only `example.com`. The mock's seed is invented data.

## Check before handing over

```bash
pnpm verify      # biome + next typegen && tsc + vitest + next build
pnpm test:e2e    # Playwright against the standalone build and the mock API
```

Report the commands and their actual result.
