import { type Page } from '@playwright/test'
import { en, expect, mockApi, test } from './fixtures'

// The CV of an application against the mock (e2e/mock-api/pool.ts): the Northwind Labs
// application has two ready versions (profile v2 and v3); a new version moves queued →
// composing → rendering → ready on each read; `failNextCv()` makes the next one fail.

const c = en.pool.cv

async function openApplication(page: Page, title: string) {
    await page.goto('/pool')
    await page
        .getByRole('link', {
            name: title,
            exact: true,
        })
        .click()
    await expect(
        page.getByRole('heading', {
            level: 1,
            name: title,
        }),
    ).toBeVisible()
}

test.describe('the CV of an application', () => {
    test('shows the newest version, its public link, the download and every version', async ({ page, context }) => {
        await context.grantPermissions([
            'clipboard-read',
            'clipboard-write',
        ])
        await openApplication(page, 'Senior Full-Stack Engineer')
        const preview = page.frameLocator('iframe[title="CV version 2, a preview"]')
        await expect(page.getByTitle('CV version 2, a preview')).toHaveAttribute('src', /\/file\?inline=1/)
        await expect(preview.locator('body')).toBeAttached()
        const link = page.getByLabel(c.publicLink)
        await expect(link).toHaveValue(
            /^https:\/\/cv\.example\.com\/.+\/Alex-Example-Senior-Full-Stack-Engineer-CV\.pdf$/,
        )
        await page
            .getByRole('button', {
                name: c.copy,
            })
            .click()
        await expect(page.getByText(c.copied)).toBeVisible()
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await link.inputValue())
        await expect(
            page.getByRole('link', {
                name: c.download,
            }),
        ).toHaveAttribute('href', /\/api\/pool\/.+\/cvs\/.+\/file$/)

        await expect(page.getByText('profile v3 · vacancy v2 · prompt 1')).toBeVisible()
        await expect(page.getByText('profile v2 · vacancy v2 · prompt 1')).toBeVisible()
        await page
            .getByRole('button', {
                name: 'Show: version 1',
            })
            .click()
        await expect(page.getByTitle('CV version 1, a preview')).toBeVisible()
        await expect(page.getByText(c.older)).toBeVisible()

        await page.getByText(c.compare.summary).click()
        // By text first: the lines of version 1 against version 2.
        const lines = page.getByRole('list', {
            name: 'Version 1 against version 2, line by line',
        })
        await expect(
            lines.getByRole('listitem').filter({
                hasText: 'only in version 1: • Cut page load time in half.',
            }),
        ).toBeVisible()
        await expect(
            lines.getByRole('listitem').filter({
                hasText: 'only in version 2: • Added idempotent webhooks to the payment flow.',
            }),
        ).toBeVisible()
        await expect(page.getByText('3 lines added, 2 removed')).toBeVisible()
        await page
            .getByRole('button', {
                name: c.compare.byPlan,
            })
            .click()
        const table = page.getByRole('table', {
            name: c.compare.caption,
        })
        await expect(
            table.getByRole('row', {
                name: /Profile version \(differs\) 2 3/,
            }),
        ).toBeVisible()
        await expect(
            table.getByRole('row', {
                name: /^Vacancy version 2 2$/,
            }),
        ).toBeVisible()
    })

    test('the PDF is framed only inline and only by this site', async ({ page }) => {
        await openApplication(page, 'Senior Full-Stack Engineer')
        const src = (await page.getByTitle('CV version 2, a preview').getAttribute('src')) ?? ''
        const url = src.split('#')[0] ?? ''
        const inline = await page.request.get(url)
        expect(inline.status()).toBe(200)
        expect(inline.headers()['content-type']).toBe('application/pdf')
        expect(inline.headers()['content-disposition']).toMatch(/^inline; filename=/)
        expect(inline.headers()['x-frame-options']).toBe('SAMEORIGIN')
        const download = await page.request.get(url.replace('?inline=1', ''))
        expect(download.headers()['content-disposition']).toMatch(/^attachment; filename=/)
        const pageResponse = await page.request.get('/pool')
        expect(pageResponse.headers()['x-frame-options']).toBe('DENY')
        expect(pageResponse.headers()['content-security-policy']).toContain("frame-src 'self'")
    })

    test('makes a CV and follows it until it is ready', async ({ page }) => {
        await openApplication(page, 'AI Product Engineer')
        await expect(page.getByText(c.none)).toBeVisible()
        await page
            .getByRole('button', {
                name: c.make,
            })
            .click()
        await expect(page.getByText(c.started)).toBeVisible()
        await expect(
            page.getByRole('status').filter({
                hasText: /^Version 1: /,
            }),
        ).toBeVisible()
        await expect(page.getByTitle('CV version 1, a preview')).toBeVisible()
        await expect(
            page.getByRole('button', {
                name: c.again,
            }),
        ).toBeEnabled()
    })

    test('a failed version says why and can be made again', async ({ page }) => {
        await mockApi.failNextCv()
        await openApplication(page, 'AI Product Engineer')
        await page
            .getByRole('button', {
                name: c.make,
            })
            .click()
        await expect(page.getByText(`Version 1 failed: ${c.failures.fit_failed}. Make it again.`)).toBeVisible()
        await page
            .getByRole('button', {
                name: c.again,
            })
            .click()
        await expect(page.getByTitle('CV version 2, a preview')).toBeVisible()
    })

    test('without a match there is no CV to make', async ({ page }) => {
        await openApplication(page, 'Platform Engineer')
        await expect(page.getByText(c.needsMatch)).toBeVisible()
        await expect(
            page.getByRole('button', {
                name: c.make,
            }),
        ).toBeDisabled()
    })

    test('a case of the match opens in the profile', async ({ page }) => {
        await openApplication(page, 'Backend Engineer, Node.js')
        await page
            .getByRole('table', {
                name: en.pool.match.requirements.caption,
            })
            .getByRole('link', {
                name: /Rebuilt the checkout on React/,
            })
            .first()
            .click()
        await expect(page).toHaveURL(/\/profile\?section=cases&case=c1$/)
        await expect(page.locator(':focus')).toHaveValue('Rebuilt the checkout on React')
    })
})

test.describe('the CV on a phone', () => {
    test.use({
        viewport: {
            width: 390,
            height: 900,
        },
    })

    test('shows page 1 as an image that opens the PDF', async ({ page }) => {
        await openApplication(page, 'Senior Full-Stack Engineer')
        const image = page.getByRole('img', {
            name: 'Page 1 of CV version 2: opens the PDF',
        })
        await image.scrollIntoViewIfNeeded()
        await expect(image).toBeVisible()
        await expect(image).toHaveJSProperty('complete', true)
        expect(await image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
        await expect(page.getByTitle('CV version 2, a preview')).toBeHidden()
    })
})

test.describe('CVs in the pool', () => {
    test('filters by a ready CV and makes CVs for the rows chosen', async ({ page }) => {
        await page.goto('/pool?hasCv=yes')
        const rows = page.getByRole('main').getByRole('list').last().getByRole('listitem')
        await expect(rows).toHaveCount(1)
        // A ready CV is said by the row's readiness; its version stage only while it moves.
        await expect(rows.first()).toContainText('CV: ready')
        await page.goto('/pool')
        await page.getByLabel('Choose AI Product Engineer, Quietloop').check()
        await page.getByLabel('Choose Platform Engineer, Aldercroft').check()
        await page
            .getByRole('button', {
                name: 'Make 1 CV',
            })
            .click()
        await expect(page.getByText('1 CV is on its way; 1 without a match skipped.')).toBeVisible()
        await expect(
            rows.filter({
                hasText: 'AI Product Engineer',
            }),
        ).toContainText('CV: ready', {
            // The pool is read again every 5 s while a row's CV moves; the mock moves it one stage per read.
            timeout: 30_000,
        })
    })
})
