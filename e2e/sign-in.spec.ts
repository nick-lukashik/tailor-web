import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { type APIRequestContext, type BrowserContext, type Page } from '@playwright/test'
import { en, expect, mockApi, test } from './fixtures'
import { ID_PORT, SSO_HOME_URL, SSO_PORT } from './servers'

// The site with accounts on (as prod) against e2e/mock-id.mjs and the mock API:
// only a session whose token carries the `tailor` role gets anything; everyone else
// is sent to HOME_URL with nothing rendered. The token through the /api proxy, the profile.

const SSO_URL = `http://127.0.0.1:${SSO_PORT}`
const ID_URL = `http://127.0.0.1:${ID_PORT}`
const AWAY = new RegExp(`^${SSO_HOME_URL.replaceAll('.', '\\.')}$`)
const WCAG = [
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
]
/** Every kind of path the site serves but the public ones (robots.txt, the probes). */
const GATED = [
    '/',
    '/profile',
    '/vacancies',
    '/vacancies/add',
    '/vacancies/00000000-0000-4000-8000-000000000000',
    '/pool',
    '/pool/import',
    '/today',
    '/pool/funnel',
    '/pool/interviews',
    '/pool/tasks',
    '/pool/needs-text',
    '/pool/settings',
    '/pool/00000000-0000-4000-8000-000000000000',
    '/nowhere',
    '/auth/error',
    '/manifest.webmanifest',
    '/opengraph-image',
    '/icon',
]

test.skip(Boolean(process.env.PW_BASE_URL), 'needs the mock account site of playwright.config.ts')
test.use({
    baseURL: SSO_URL,
})

/** Signed in at the account site as `email` (the session cookie is set), without opening this site. */
async function signIn(context: BrowserContext, email: string) {
    await context.addCookies([
        {
            name: 'e2e_email',
            value: encodeURIComponent(email),
            url: ID_URL,
        },
    ])
    const response = await context.request.get(`${ID_URL}/login?continue=${encodeURIComponent(SSO_URL)}`, {
        maxRedirects: 0,
    })
    expect(response.status()).toBe(303)
}

/** Signed in at the account site as `email`, and on `path` of this site. */
async function signedIn(page: Page, context: BrowserContext, email: string, path = '/profile?lang=en') {
    await context.addCookies([
        {
            name: 'e2e_email',
            value: encodeURIComponent(email),
            url: ID_URL,
        },
    ])
    await page.goto(`${ID_URL}/login?continue=${encodeURIComponent(`${SSO_URL}${path}`)}`)
    await expect(page).toHaveURL(`${SSO_URL}${path}`)
}

async function account(page: Page, email: string) {
    const response = await page.request.get(`${ID_URL}/test/sessions?email=${encodeURIComponent(email)}`)
    return (await response.json()) as {
        userId: string
        live: number
        refreshes: number
        /** Access tokens in the order they were issued. */
        issued: string[]
    }
}

/** `sub` of the (unsigned, JWT-shaped) mock token in an Authorization header. */
const subjectOf = (authorization: string | string[] | undefined) => {
    const payload = /^Bearer [\w-]+\.([\w-]+)\.[\w-]+$/.exec(String(authorization ?? ''))?.[1]
    return payload
        ? (
              JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
                  sub: string
              }
          ).sub
        : undefined
}

const header = (page: Page) => page.getByRole('banner')
const sessionCookie = async (context: BrowserContext) =>
    (await context.cookies(SSO_URL)).find(cookie => cookie.name === 'nl_session')

/** Every gated path answers a bare 307 to the landing; /api a bare 404; the API hears nothing. */
async function expectNothingHere(request: APIRequestContext) {
    for (const path of GATED) {
        const response = await request.get(`${path}?lang=en`, {
            maxRedirects: 0,
        })
        expect(response.status(), path).toBe(307)
        expect(response.headers().location, path).toMatch(AWAY)
        expect(response.headers()['cache-control'], path).toContain('no-store')
        // Next.js writes the target as the body of a redirect; nothing else.
        expect([
            '',
            response.headers().location,
        ]).toContain(await response.text())
    }
    for (const method of [
        'GET',
        'POST',
        'PUT',
        'PATCH',
        'DELETE',
    ]) {
        const response = await request.fetch('/api/profile', {
            method,
            headers: {
                origin: SSO_URL,
            },
            ...(method === 'GET'
                ? {}
                : {
                      data: {},
                  }),
        })
        expect(response.status(), method).toBe(404)
        expect(await response.json()).toMatchObject({
            code: 'NOT_FOUND',
            message: 'Not found',
        })
    }
    expect((await request.get('/api/me')).status()).toBe(404)
    expect((await request.get('/api/vacancies')).status()).toBe(404)
    expect((await request.get('/api/pool')).status()).toBe(404)
    expect(
        (
            await request.post('/api/vacancies/intake', {
                headers: {
                    origin: SSO_URL,
                },
                data: {
                    items: [],
                },
            })
        ).status(),
    ).toBe(404)
    expect(await mockApi.requests()).toEqual([])
}

test.describe('without access', () => {
    test('without a session: every page is a bare redirect to the landing, /api a 404', async ({ request }) => {
        await expectNothingHere(request)
        // What stays public says nothing.
        const robots = await request.get('/robots.txt')
        expect(robots.status()).toBe(200)
        expect(await robots.text()).toContain('Disallow: /')
        expect((await request.get('/health/live')).status()).toBe(200)
    })

    test('a browser lands on the landing with no word of this site', async ({ page }) => {
        for (const path of [
            '/',
            '/profile?lang=en',
        ]) {
            await page.goto(path)
            await expect(page).toHaveURL(AWAY)
            await expect(page).toHaveTitle('Landing')
        }
    })

    test('signed in without the tailor role: the same, and the shared session stays', async ({ context }) => {
        const email = `guest-${randomUUID()}@example.com`
        await signIn(context, email)
        const cookie = await sessionCookie(context)
        expect(cookie).toBeDefined()
        await expectNothingHere(context.request)
        // Still signed in to every other site: only Tailor is closed.
        expect((await sessionCookie(context))?.value).toBe(cookie?.value)
    })

    test('a session that ended elsewhere: away, and the cookie goes', async ({ context }) => {
        const email = `e2e-${randomUUID()}@example.com`
        await signIn(context, email)
        await context.request.post(`${ID_URL}/test/revoke`, {
            data: {
                email,
            },
        })
        const response = await context.request.get('/profile?lang=en', {
            headers: {
                accept: 'text/html',
            },
            maxRedirects: 0,
        })
        expect(response.status()).toBe(307)
        expect(response.headers().location).toMatch(AWAY)
        expect(await sessionCookie(context)).toBeUndefined()
    })
})

test.describe('signed in', () => {
    test('with the role: / leads to the day; the header shows the person and "Sign out"', async ({ page, context }) => {
        const email = `e2e-${randomUUID()}@example.com`
        await signIn(context, email)
        await page.goto('/?lang=en')
        await expect(page).toHaveURL(`${SSO_URL}/today`)
        await expect(header(page).getByText(email)).toBeVisible()
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: en.today.heading,
            }),
        ).toBeVisible()
        const html = await page.content()
        for (const token of (await account(page, email)).issued) expect(html).not.toContain(token)
        const results = await new AxeBuilder({
            page,
        })
            .withTags(WCAG)
            .analyze()
        expect(results.violations).toEqual([])

        await header(page)
            .getByRole('button', {
                name: en.nav.signOut,
            })
            .click()
        // Signed out, nothing is left here for this person.
        await expect(page).toHaveURL(AWAY)
        expect((await account(page, email)).live).toBe(0)
        expect(await sessionCookie(context)).toBeUndefined()
    })

    test('pages and /api send the access token to the API, never the cookie', async ({ page, context }) => {
        const email = `e2e-${randomUUID()}@example.com`
        await signedIn(page, context, email)
        const { userId } = await account(page, email)
        await expect(page.getByText(en.profile.empty.title)).toBeVisible()
        await page
            .getByRole('button', {
                name: en.profile.versions.open,
            })
            .click()
        await expect(page.getByText(en.profile.versions.empty)).toBeVisible()

        const requests = await mockApi.requests()
        // The server's read of the profile, then the browser's call through /api.
        expect(requests.map(request => request.path)).toEqual(
            expect.arrayContaining([
                '/api/v1/profile',
                '/api/v1/profile/versions',
            ]),
        )
        for (const request of requests) {
            expect(subjectOf(request.headers.authorization), request.path).toBe(userId)
            expect(request.headers.cookie, request.path).toBeUndefined()
        }
    })

    test('a cross-site write is refused, even with the session', async ({ page, context }) => {
        await signedIn(page, context, `e2e-${randomUUID()}@example.com`)
        for (const headers of [
            {
                origin: 'https://elsewhere.example',
            } as Record<string, string>,
            {
                'sec-fetch-site': 'same-site',
            },
        ]) {
            const response = await page.request.put('/api/profile', {
                headers,
                data: {},
            })
            expect(response.status()).toBe(403)
            expect(await response.json()).toMatchObject({
                code: 'FORBIDDEN',
            })
        }
        expect((await mockApi.requests()).filter(request => request.method === 'PUT')).toEqual([])
    })

    test('an expiring token is refreshed before the page, and the page already sends the new one', async ({
        page,
        context,
    }) => {
        const email = `short-${randomUUID()}@example.com`
        await signedIn(page, context, email)
        await expect(page.getByText(en.profile.empty.title)).toBeVisible()
        const first = await account(page, email)
        expect(first.refreshes).toBeGreaterThanOrEqual(1)
        const [fromLogin, refreshed] = first.issued
        const [render] = (await mockApi.requests()).filter(request => request.path === '/api/v1/profile')
        // The cookie the request came with held the token of the sign-in; the page used the refreshed one.
        expect(render?.headers.authorization).toBe(`Bearer ${refreshed}`)
        expect(render?.headers.authorization).not.toBe(`Bearer ${fromLogin}`)

        await page.reload()
        await expect(page.getByText(en.profile.empty.title)).toBeVisible()
        expect((await account(page, email)).refreshes).toBeGreaterThan(first.refreshes)
    })
})

test.describe('profile', () => {
    const text = en.profile

    test('a first profile is saved through the form, as the person the token names', async ({ page, context }) => {
        const email = `e2e-${randomUUID()}@example.com`
        await signedIn(page, context, email)
        const { userId } = await account(page, email)
        await page
            .getByRole('button', {
                name: text.fields.person.names._add,
            })
            .click()
        await page.getByLabel(text.fields.person.names.firstName._).fill('Sam')
        await page
            .getByRole('button', {
                name: text.save.save,
                exact: true,
            })
            .click()
        await expect(page.getByText('Saved: version 1')).toBeVisible()

        const saves = (await mockApi.requests()).filter(request => request.method === 'PUT')
        expect(saves).toHaveLength(1)
        expect(subjectOf(saves[0]?.headers.authorization)).toBe(userId)
        expect(saves[0]?.headers.cookie).toBeUndefined()

        // Read back on a fresh page.
        await page.reload()
        await expect(page.getByLabel(text.fields.person.names.firstName._)).toHaveValue('Sam')
        const results = await new AxeBuilder({
            page,
        })
            .withTags(WCAG)
            .analyze()
        expect(results.violations).toEqual([])
    })

    test('the master CV is downloaded through /api with the token', async ({ page, context }) => {
        await signedIn(page, context, `e2e-${randomUUID()}@example.com`)
        const masterCv = page.getByRole('button', {
            name: text.masterCv.button,
        })
        // Nothing to build a CV from before the first save.
        await expect(masterCv).toBeDisabled()
        await page
            .getByRole('button', {
                name: text.save.save,
                exact: true,
            })
            .click()
        await expect(page.getByText('Saved: version 1')).toBeVisible()
        const download = page.waitForEvent('download')
        await masterCv.click()
        expect((await download).suggestedFilename()).toBe('Alex-Example-Senior-Full-Stack-Engineer-CV.pdf')
        const [pdfCall] = (await mockApi.requests()).filter(request => request.path === '/api/v1/profile/cv.pdf')
        expect(pdfCall?.headers.authorization).toMatch(/^Bearer /)
        expect(pdfCall?.headers.cookie).toBeUndefined()
    })
})
