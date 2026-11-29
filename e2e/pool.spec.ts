import { type Page } from '@playwright/test'
import { en, expect, mockApi, test } from './fixtures'

// The applications against the mock's pool (e2e/mock-api/pool.ts): seven rows on the seeded
// vacancies. Northwind Labs applied (A, strong), Harbor & Pine new (D, a red flag),
// Quietloop to apply, Aldercroft not matched, Larkfield rejected, Cobalt waiting for its
// vacancy, and a Northwind Labs row that repeats the first one.

const p = en.pool
const rows = (page: Page) =>
    page
        .getByRole('list', {
            name: en.pool.listLabel,
        })
        .getByRole('listitem')
const toggle = (page: Page, name: string) =>
    page.getByRole('main').getByRole('button', {
        name: new RegExp(`^${name} \\d+$`),
    })
const filters = (page: Page) =>
    page.getByRole('complementary', {
        name: p.filters.label,
    })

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

test.describe('the applications', () => {
    test('lists the pool with counts per status, the header link current', async ({ page }) => {
        await page.goto('/pool')
        await expect(
            page.getByRole('banner').getByRole('link', {
                name: en.nav.pool,
                exact: true,
            }),
        ).toHaveAttribute('aria-current', 'page')
        await expect(
            page.getByRole('status').filter({
                hasText: '7 of 7 applications',
            }),
        ).toBeVisible()
        await expect(rows(page)).toHaveCount(7)
        await expect(toggle(page, p.statuses.new)).toHaveAccessibleName(`${p.statuses.new} 4`)
        await expect(toggle(page, p.statuses.applied)).toHaveAccessibleName(`${p.statuses.applied} 1`)
        // The queue order: group A first, then priority.
        await expect(rows(page).first()).toContainText('Senior Full-Stack Engineer')
    })

    test('filters stay in the address and count among each other', async ({ page }) => {
        await page.goto('/pool')
        await toggle(page, p.statuses.new).click()
        await expect(page).toHaveURL(/\/pool\?status=new$/)
        await expect(rows(page)).toHaveCount(4)
        // Among the new ones: two in group B... none in group C.
        await expect(
            filters(page).getByRole('button', {
                name: /^C \d+$/,
            }),
        ).toHaveAccessibleName('C 0')
        await filters(page)
            .getByRole('button', {
                name: /^With red flags \d+$/,
            })
            .click()
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Harbor & Pine')
        await page.goBack()
        await expect(rows(page)).toHaveCount(4)
        await page.goto('/pool?vacancy=waiting')
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Cobalt')
    })

    test('the filters scroll on their own, apart from the list', async ({ page }) => {
        await page.setViewportSize({
            width: 1280,
            height: 600,
        })
        await page.goto('/pool')
        const panel = page.getByRole('complementary', {
            name: p.filters.label,
        })
        await expect(panel.getByRole('button').first()).toBeVisible()
        const scroll = await panel.evaluate(aside => {
            const pageBefore = window.scrollY
            aside.scrollTop = aside.scrollHeight
            return {
                taller: aside.scrollHeight > aside.clientHeight,
                scrolled: aside.scrollTop > 0,
                pageStill: window.scrollY === pageBefore,
                fitsUnderHeader: aside.getBoundingClientRect().height <= window.innerHeight - 96,
            }
        })
        expect(scroll).toEqual({
            taller: true,
            scrolled: true,
            pageStill: true,
            fitsUnderHeader: true,
        })
    })

    test('search and sorting', async ({ page }) => {
        await page.goto('/pool')
        await page
            .getByRole('searchbox', {
                name: p.filters.search,
            })
            .fill('harbor')
        await expect(page).toHaveURL(/q=harbor/)
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Harbor & Pine')
        await page.goto('/pool')
        // Picked until the page has come alive: the rows are rendered on the server, so a sort chosen
        // before the client router is up changes only the address and leaves the rows in queue order.
        const sort = page.getByLabel(p.sort.label)
        await expect(async () => {
            await sort.selectOption('queue')
            await sort.selectOption('newest')
            await expect(rows(page).first()).toContainText('(reposted)', {
                timeout: 1000,
            })
        }).toPass()
        await expect(page).toHaveURL(/sort=newest/)
    })

    test('changes the status of the rows chosen', async ({ page }) => {
        await page.goto('/pool?status=new')
        await page.getByLabel('Choose Platform Engineer, Aldercroft').check()
        await page.getByLabel('Choose Cobalt — Staff Frontend Engineer').check()
        const bar = page.getByRole('region', {
            name: p.bulk.label,
        })
        await expect(bar.getByRole('status')).toHaveText('2 chosen')
        await bar.getByLabel(p.bulk.status).selectOption('skipped')
        await bar
            .getByRole('button', {
                name: p.bulk.apply,
            })
            .click()
        await expect(page.getByText('2 applications are now “Skipped”.')).toBeVisible()
        await expect(bar).toBeHidden()
        await expect(rows(page)).toHaveCount(2)
        await expect(toggle(page, p.statuses.skipped)).toHaveAccessibleName(`${p.statuses.skipped} 2`)
    })

    test('an empty pool leads to the base', async ({ page }) => {
        await mockApi.clearPool()
        await page.goto('/pool')
        await expect(page.getByText(p.list.empty)).toBeVisible()
        await expect(
            page.getByRole('main').getByRole('link', {
                name: p.list.toBase,
            }),
        ).toBeVisible()
    })
})

test.describe('an application', () => {
    test('shows the match: coverage by cases, red flags, the group suggested', async ({ page }) => {
        await openApplication(page, 'Backend Engineer, Node.js')
        await expect(
            page.getByRole('link', {
                name: p.application.card,
            }),
        ).toHaveAttribute('href', /\/vacancies\//)
        const table = page.getByRole('table', {
            name: p.match.requirements.caption,
        })
        await expect(table.getByRole('row')).toHaveCount(4)
        // A case is named by the profile and leads to the cases of the profile.
        const caseLink = table.getByRole('link', {
            name: /Rebuilt the checkout on React/,
        })
        await expect(caseLink).toHaveAttribute('href', '/profile?section=cases&case=c1')
        await expect(caseLink).toContainText('Acme Print')
        await expect(page.getByText('Hybrid in Berlin: two days a week in the office')).toBeVisible()
        await expect(page.getByText(p.match.baseCv.no)).toBeVisible()
        await expect(page.getByText('D: a red flag rules it out (office)')).toBeVisible()
    })

    test('the group Tailor suggests can be set in one click', async ({ page }) => {
        // Larkfield is set to C; its match suggests B.
        await openApplication(page, 'Senior Frontend Engineer, React')
        await page
            .getByRole('button', {
                name: 'Set group B',
            })
            .click()
        await expect(
            page.getByRole('button', {
                name: 'Set group B',
            }),
        ).toBeHidden()
        await expect(
            page.getByLabel(p.edit.group, {
                exact: true,
            }),
        ).toHaveValue('B')
    })

    test('saves status, priority and notes, and the history shows them', async ({ page }) => {
        await openApplication(page, 'Platform Engineer')
        await page.getByLabel(p.edit.status).selectOption('to_apply')
        await page.getByLabel(p.edit.priority).fill('120')
        await page
            .getByRole('button', {
                name: p.edit.save,
            })
            .click()
        await expect(page.getByText(p.edit.priorityRange)).toBeVisible()
        await page.getByLabel(p.edit.priority).fill('2')
        await page.getByLabel(p.edit.notes).fill('Ask about the on-call.')
        await page
            .getByRole('button', {
                name: p.edit.save,
            })
            .click()
        await expect(page.getByText(p.edit.saved)).toBeVisible()
        const history = page.getByRole('region', {
            name: p.history.title,
        })
        await expect(history).toContainText(`${p.history.kinds.status} · ${p.statuses.new} → ${p.statuses.to_apply}`)
        await expect(history).toContainText(`${p.history.kinds.priority} · 2`)
        await expect(history).toContainText(p.history.kinds.notes)
        await expect(
            page
                .getByRole('main')
                .getByText(p.statuses.to_apply, {
                    exact: true,
                })
                .first(),
        ).toBeVisible()
    })

    test('a match runs, is followed, and lands', async ({ page }) => {
        await openApplication(page, 'Platform Engineer')
        await expect(page.getByText(p.match.none)).toBeVisible()
        await page
            .getByRole('button', {
                name: p.match.run,
            })
            .click()
        await expect(page.getByText(p.match.started)).toBeVisible()
        await expect(
            page.getByRole('table', {
                name: p.match.requirements.caption,
            }),
        ).toBeVisible()
        await expect(
            page.getByRole('button', {
                name: p.match.again,
            }),
        ).toBeEnabled()
    })

    test('waiting rows and repeats say so', async ({ page }) => {
        await openApplication(page, 'Cobalt — Staff Frontend Engineer')
        await expect(page.getByText(p.application.waiting)).toBeVisible()
        await openApplication(page, 'Northwind Labs — Senior Full-Stack Engineer (reposted)')
        await page
            .getByRole('link', {
                name: 'another application',
            })
            .click()
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: 'Senior Full-Stack Engineer',
            }),
        ).toBeVisible()
        await expect(
            page.getByRole('region', {
                name: '1 row repeats this one',
            }),
        ).toBeVisible()
    })

    test('names earlier applications to the same company', async ({ page }) => {
        // The other Larkfield posting goes to the pool from its card; the first one was rejected.
        await page.goto('/vacancies?q=larkfield')
        await expect(
            page.getByRole('link', {
                name: /^In applications: /,
            }),
        ).toHaveCount(1)
        await page
            .getByRole('button', {
                name: /^To applications: /,
            })
            .click()
        await expect(
            page.getByRole('link', {
                name: /^In applications: /,
            }),
        ).toHaveCount(2)
        // The second Larkfield posting is the older one: the last row.
        await page
            .getByRole('link', {
                name: /^In applications: /,
            })
            .last()
            .click()
        await expect(
            page.getByRole('heading', {
                name: p.application.before,
            }),
        ).toBeVisible()
        const before = page.getByRole('region', {
            name: p.application.before,
        })
        await expect(before.getByRole('link')).toHaveCount(1)
        await expect(before).toContainText(p.statuses.rejected)
    })

    test('each row says what of it is ready to send', async ({ page }) => {
        const r = en.pool.readiness
        const state = (part: keyof typeof r.parts, value: keyof typeof r.states) =>
            r.item.replace('{part}', r.parts[part]).replace('{state}', r.states[value])
        await page.goto('/pool')
        const northwind = rows(page)
            .filter({
                hasText: 'Northwind Labs',
            })
            .filter({
                hasNotText: 'reposted',
            })
        await expect(northwind).toContainText(state('cv', 'ready'))
        await expect(northwind).toContainText(state('answers', 'ready'))
        await expect(northwind).toContainText(state('letters', 'ready'))
        await expect(
            rows(page).filter({
                hasText: 'Quietloop',
            }),
        ).toContainText(state('letters', 'none'))
    })

    test('an application that is not there says so', async ({ page }) => {
        await page.goto('/pool/00000000-0000-4000-8000-000000000000')
        await expect(page.getByText(p.application.notFound)).toBeVisible()
    })
})

test.describe('no import in the app (D-166)', () => {
    test('the parts have no import, and its address is no screen', async ({ page }) => {
        await page.goto('/pool')
        const parts = page.getByRole('navigation', {
            name: p.nav.label,
        })
        await expect(parts.getByRole('link')).toHaveText([
            p.nav.list,
            p.nav.funnel,
            p.nav.interviews,
            p.nav.tasks,
            p.nav.needsText,
            p.nav.settings,
        ])
        // `import` is no screen now, only an id no application has.
        await page.goto('/pool/import')
        await expect(page.getByText(p.application.notFound)).toBeVisible()
    })
})
