import { test as base, expect, type Page } from '@playwright/test'
import en from '../src/i18n/messages/en.json' with { type: 'json' }
import ru from '../src/i18n/messages/ru.json' with { type: 'json' }
import { type Profile } from '../src/lib/api/types'
import { API_DOWN_PORT, GTM_PORT, MOCK_API_PORT } from './servers'

/**
 * Waits for the page's finite animations (a dialog or a toast coming in) to end,
 * so axe reads the colours they end with, not a frame halfway.
 */
export async function animationsDone(page: Page) {
    await page.evaluate(() =>
        Promise.all(
            document
                .getAnimations()
                .filter(animation => animation.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY)
                .map(animation => animation.finished.catch(() => undefined)),
        ),
    )
}

/** UI strings come from the catalogs, so a copy change does not break tests. */
export { en, ru }

const external = Boolean(process.env.PW_BASE_URL)

/** The mock API (started by playwright.config.ts, or yours with PW_BASE_URL). */
export const API_URL = process.env.PW_API_URL ?? `http://127.0.0.1:${MOCK_API_PORT}`

/**
 * The same build started with GTM_ID (playwright.config.ts). Against
 * PW_BASE_URL it is set only by PW_GTM_URL; without it those tests skip.
 */
export const GTM_URL = process.env.PW_GTM_URL ?? (external ? undefined : `http://127.0.0.1:${GTM_PORT}`)
/** The same build with an API that does not answer; only with the bundled servers. */
export const API_DOWN_URL = external ? undefined : `http://127.0.0.1:${API_DOWN_PORT}`

type Fixtures = {
    /** CSP violations reported by the page; the test fails if any are left. */
    cspViolations: string[]
}

/**
 * Every test fails on any Content Security Policy violation the page reports, and
 * starts from the mock's seed (one profile at version 3, e2e/mock-api/seed.ts; seven open
 * vacancies and a closed one, e2e/mock-api/vacancies.ts).
 */
export const test = base.extend<Fixtures>({
    cspViolations: [
        async ({ page }, use) => {
            const violations: string[] = []
            page.on('console', message => {
                if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) {
                    violations.push(message.text())
                }
            })
            await use(violations)
            expect(violations, 'CSP violations').toEqual([])
        },
        {
            auto: true,
        },
    ],
    page: async ({ page }, use) => {
        await mockApi.reset()
        await use(page)
    },
})

export { expect }

/** One request as the mock API received it (e2e/mock-api/server.ts). */
export type ReceivedRequest = {
    method: string
    path: string
    headers: Record<string, string | string[] | undefined>
    bodyBytes?: number
    aborted: boolean
}

const hook = async (path: string, body?: unknown) => {
    const response = await fetch(`${API_URL}${path}`, {
        method: 'POST',
        ...(body === undefined
            ? {}
            : {
                  headers: {
                      'content-type': 'application/json',
                  },
                  body: JSON.stringify(body),
              }),
    })
    expect(response.status, `mock hook ${path}`).toBe(204)
}

/** Test hooks of the mock API (e2e/mock-api/server.ts). */
export const mockApi = {
    /** Back to the seed, request log cleared. */
    reset: () => hook('/__mock/reset'),
    /** The requests that reached the mock since the last reset. */
    async requests(): Promise<ReceivedRequest[]> {
        return (await fetch(`${API_URL}/__mock/requests`)).json() as Promise<ReceivedRequest[]>
    },
    /** Nobody has saved a profile yet: GET /profile is 404. */
    clearProfile: () => hook('/__mock/profile/clear'),
    /** The profile is saved again from elsewhere: the page's version is stale. */
    saveElsewhere: () => hook('/__mock/profile/bump'),
    /** The PDF tool answers, is busy (503 with retry-after), or the profile does not make a CV (422). */
    pdf: (mode: 'ok' | 'busy' | 'unprocessable') =>
        hook('/__mock/pdf', {
            mode,
        }),
    /** The id of a seeded vacancy, by its company (e2e/mock-api/vacancies.ts). */
    async vacancyId(company: string) {
        const response = await fetch(`${API_URL}/__mock/vacancies/${encodeURIComponent(company)}`)
        expect(response.status, `seeded vacancy ${company}`).toBe(200)
        return (
            (await response.json()) as {
                id: string
            }
        ).id
    },
    /** The base, the intake runs and the pool are empty. */
    clearVacancies: () => hook('/__mock/vacancies/clear'),
    /** The pool is empty. */
    clearPool: () => hook('/__mock/pool/clear'),
    /** The next CV version fails (`fit_failed`). */
    failNextCv: () => hook('/__mock/cv/fail'),
    /** Northwind's interviews are over and it has been quiet for three weeks: a "no answer?" item. */
    quietNorthwind: () => hook('/__mock/agenda/quiet'),
    /** `count` more open vacancies, for paging. */
    manyVacancies: (count: number) =>
        hook('/__mock/vacancies/many', {
            count,
        }),
    /** The saved profile, read straight from the mock. */
    async profile() {
        const response = await fetch(`${API_URL}/api/v1/profile`)
        return (await response.json()) as Profile
    },
}
