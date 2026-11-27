import { type Page } from '@playwright/test'
import { en, expect, mockApi, test } from './fixtures'

// Parts built by older rules than today's (D-175) against the mock's seed (e2e/mock-api/pool.ts):
// Harbor & Pine's vacancy and match, Quietloop's match, Northwind's CV and materials (sent),
// Larkfield's CV (rejected, so sent too). Nothing is rebuilt by itself; a sent application never is.

const p = en.pool
const r = en.pool.rebuild
const plural = (text: string, count: number) =>
    // The English "one" and "other" forms of an ICU plural, with "#" filled in.
    (new RegExp(`${count === 1 ? 'one' : 'other'} \\{([^}]*)\\}`).exec(text)?.[1] ?? '').replace('#', String(count))
const rows = (page: Page) =>
    page
        .getByRole('list', {
            name: p.listLabel,
        })
        .getByRole('listitem')
const row = (page: Page, company: string) =>
    rows(page)
        .filter({
            hasText: company,
        })
        .filter({
            hasNotText: 'reposted',
        })
const oldRules = (...parts: string[]) =>
    `${en.pool.stale.mark}: ${new Intl.ListFormat('en', {
        type: 'conjunction',
    }).format(parts)}`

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

test.describe('old rules', () => {
    test('the pool marks what was built by older rules and filters by it', async ({ page }) => {
        await page.goto('/pool')
        await expect(row(page, 'Harbor & Pine')).toContainText(oldRules('vacancy', 'match', 'CV'))
        await expect(row(page, 'Northwind Labs')).toContainText(oldRules('CV', 'materials'))
        await expect(row(page, 'Aldercroft')).not.toContainText(en.pool.stale.mark)
        await page
            .getByRole('complementary', {
                name: p.filters.label,
            })
            .getByRole('button', {
                name: new RegExp(`^${p.staleValues.yes} \\d+$`),
            })
            .click()
        await expect(page).toHaveURL(/stale=yes/)
        await expect(rows(page)).toHaveCount(4)
    })

    test('rebuilds a batch by today’s rules: sent ones and fresh ones are skipped, with reasons', async ({ page }) => {
        await page.goto('/pool')
        await page.getByLabel('Choose Backend Engineer, Node.js, Harbor & Pine').check()
        await page.getByLabel('Choose Senior Full-Stack Engineer, Northwind Labs').check()
        await page.getByLabel('Choose Platform Engineer, Aldercroft').check()
        await page
            .getByRole('button', {
                name: plural(r.bulk, 1),
            })
            .click()
        const result = page.getByRole('region', {
            name: r.resultLabel,
        })
        await expect(result).toContainText(plural(r.started, 1))
        await expect(result).toContainText(plural(r.skipped.sent, 1))
        await expect(result).toContainText(plural(r.skipped.not_stale, 1))
        // Its CV waits for the new match.
        await expect(result).toContainText('1 application: the CV will start after the match.')
        // Harbor & Pine's vacancy and match are built by today's rules now, its CV not yet; Northwind, sent, keeps what went out.
        await expect(row(page, 'Harbor & Pine')).toContainText(oldRules('CV'))
        await expect(row(page, 'Northwind Labs')).toContainText(oldRules('CV', 'materials'))
        await result
            .getByRole('button', {
                name: r.dismiss,
            })
            .click()
        await expect(result).toBeHidden()
    })

    test('one application: its marks, the rebuild and what it started', async ({ page }) => {
        await openApplication(page, 'AI Product Engineer')
        const panel = page.getByRole('region', {
            name: r.title,
        })
        await expect(panel).toContainText(r.lead.replace('{list}', 'match'))
        await expect(
            page
                .getByRole('region', {
                    name: en.pool.match.title,
                })
                .getByText(en.pool.stale.mark),
        ).toBeVisible()
        await panel
            .getByRole('button', {
                name: r.one,
            })
            .click()
        await expect(panel.getByRole('status')).toHaveText(plural(r.started, 1))
        await expect(panel).not.toContainText(r.lead.replace('{list}', 'match'))
    })

    test('a sent application keeps its marks and offers no rebuild', async ({ page }) => {
        await openApplication(page, 'Senior Full-Stack Engineer')
        const panel = page.getByRole('region', {
            name: r.title,
        })
        await expect(panel).toContainText(r.sentNote)
        await expect(
            panel.getByRole('button', {
                name: r.one,
            }),
        ).toHaveCount(0)
        await expect(
            page
                .getByRole('region', {
                    name: en.pool.cv.title,
                })
                .getByText(en.pool.stale.mark)
                // The block's own mark; the newest version in the list carries one too.
                .first(),
        ).toBeVisible()
        await expect(
            page
                .getByRole('region', {
                    name: en.pool.pack.title,
                })
                .getByText(en.pool.stale.mark),
        ).toBeVisible()
    })

    test('the vacancy card marks a parse by older rules, until the vacancy is rebuilt', async ({ page }) => {
        const id = await mockApi.vacancyId('Harbor & Pine')
        await page.goto(`/vacancies/${id}`)
        await expect(
            page.getByText(en.pool.stale.mark, {
                exact: true,
            }),
        ).toBeVisible()
        await openApplication(page, 'Backend Engineer, Node.js')
        await page
            .getByRole('region', {
                name: r.title,
            })
            .getByRole('button', {
                name: r.one,
            })
            .click()
        await expect(
            page
                .getByRole('region', {
                    name: r.title,
                })
                .getByRole('status'),
        ).toContainText(plural(r.started, 1))
        await page.goto(`/vacancies/${id}`)
        await expect(
            page.getByRole('heading', {
                level: 1,
            }),
        ).toBeVisible()
        await expect(
            page.getByText(en.pool.stale.mark, {
                exact: true,
            }),
        ).toHaveCount(0)
    })

    test('the day marks a row built by older rules', async ({ page }) => {
        await page.goto('/today')
        await expect(
            page
                .getByRole('list', {
                    name: en.today.apply.listLabel,
                })
                .getByRole('listitem')
                .filter({
                    hasText: 'Quietloop',
                }),
        ).toContainText(oldRules('match'))
    })
})
