import { type Page } from '@playwright/test'
import { en, expect, mockApi, test } from './fixtures'

// The vacancy screens against the mock's base (e2e/mock-api/vacancies.ts): seven open
// vacancies and a closed one; a link with "needs-text" cannot be read, a text with
// "!fail" fails to parse once, a link already in the base is a duplicate.

const v = en.vacancies
const rows = (page: Page) =>
    page
        .getByRole('main')
        .getByRole('listitem')
        .filter({
            has: page.getByRole('link'),
        })
const facet = (page: Page, name: string) =>
    page
        .getByRole('complementary', {
            name: v.filters.label,
        })
        .getByRole('button', {
            name: new RegExp(`^${name} \\d+$`),
        })
/** The page is hydrated once the pool is read in the browser: a row links to its application. */
const hydrated = (page: Page) =>
    expect(
        page
            .getByRole('link', {
                name: /^In applications: /,
            })
            .first(),
    ).toBeVisible()
const format = (page: Page) =>
    page
        .getByRole('group', {
            name: v.filters.remote,
        })
        .first()
const item = (page: Page, text: string) =>
    page
        .getByRole('list', {
            name: v.progress.items,
        })
        .getByRole('listitem')
        .filter({
            hasText: text,
        })

test.describe('the base', () => {
    test('lists the open vacancies, newest first, with the header link current', async ({ page }) => {
        await page.goto('/vacancies')
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: v.heading,
            }),
        ).toBeVisible()
        await expect(
            page.getByRole('link', {
                name: en.nav.vacancies,
            }),
        ).toHaveAttribute('aria-current', 'page')
        await expect(
            page.getByRole('status').filter({
                hasText: '7 of 7 vacancies',
            }),
        ).toBeVisible()
        await expect(rows(page)).toHaveCount(7)
        await expect(rows(page).first()).toContainText('Platform Engineer')
        // Closed ones stay out of the default list.
        await expect(page.getByText('Tessera Pay')).toHaveCount(0)
    })

    test('the filters stay in their column on a laptop screen', async ({ page }) => {
        await page.setViewportSize({
            width: 1512,
            height: 795,
        })
        await page.goto('/vacancies')
        const panel = page.getByRole('complementary', {
            name: en.vacancies.filters.label,
        })
        await expect(panel.locator('select').first()).toBeVisible()
        // A facet value as long as real data gives ("North America Remote / San Francisco, CA") is cut, and
        // never widens the panel past its column.
        const overflow = await panel.evaluate(aside => {
            const chip = aside.querySelector('button:has(> .truncate)')
            const copy = chip?.cloneNode(true)
            if (!(copy instanceof HTMLElement) || !chip?.parentElement) throw new Error('no facet value')
            const label = copy.querySelector('span') ?? copy
            label.textContent = 'North America Remote / San Francisco, CA, and a few more words'
            chip.parentElement.append(copy)
            const right = aside.getBoundingClientRect().right
            return [
                ...aside.querySelectorAll('*'),
            ].filter(node => node.getBoundingClientRect().right > right + 1).length
        })
        expect(overflow).toBe(0)
    })

    test('the filters scroll on their own, apart from the list', async ({ page }) => {
        await page.setViewportSize({
            width: 1280,
            height: 600,
        })
        await page.goto('/vacancies')
        const panel = page.getByRole('complementary', {
            name: en.vacancies.filters.label,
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

    test('a facet filters at once and stays in the address; Back undoes it', async ({ page }) => {
        await page.goto('/vacancies')
        await facet(page, 'Backend').click()
        await expect(page).toHaveURL(/\/vacancies\?role=backend$/)
        await expect(facet(page, 'Backend')).toHaveAttribute('aria-pressed', 'true')
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Harbor & Pine')
        await facet(page, 'AI').click()
        await expect(page).toHaveURL(/role=backend%2Cai$/)
        await expect(rows(page)).toHaveCount(2)
        await page.goBack()
        await expect(rows(page)).toHaveCount(1)
        await page.goBack()
        await expect(rows(page)).toHaveCount(7)
    })

    test('tags must all match; a shared address opens filtered', async ({ page }) => {
        await page.goto('/vacancies?tags=fintech,b2b')
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Northwind Labs')
        await page
            .getByRole('button', {
                name: v.filters.reset,
            })
            .click()
        await expect(page).toHaveURL(/\/vacancies$/)
        await expect(rows(page)).toHaveCount(7)
    })

    test('facet counts follow the other filters', async ({ page }) => {
        await page.goto('/vacancies')
        const remote = format(page).getByRole('button', {
            name: /^Remote \d+$/,
        })
        await expect(remote).toHaveAccessibleName('Remote 5')
        await facet(page, 'Frontend').click()
        await expect(rows(page)).toHaveCount(2)
        // Among the frontend vacancies two are remote; the role facet itself still counts every role.
        await expect(remote).toHaveAccessibleName('Remote 2')
        await expect(facet(page, 'Backend')).toHaveAccessibleName('Backend 1')
        await expect(
            page.getByRole('status').filter({
                hasText: '2 of 2 vacancies',
            }),
        ).toBeVisible()
    })

    test('a vacancy goes to the applications from its row', async ({ page }) => {
        await page.goto('/vacancies?q=talent')
        const row = rows(page).first()
        await row
            .getByRole('button', {
                name: 'To applications: Talent pool: engineers',
            })
            .click()
        await expect(page.getByText('Added to applications: Talent pool: engineers')).toBeVisible()
        await expect(
            row.getByRole('link', {
                name: 'In applications: Talent pool: engineers',
            }),
        ).toBeVisible()
        await row
            .getByRole('link', {
                name: 'In applications: Talent pool: engineers',
            })
            .click()
        await expect(page).toHaveURL(/\/pool\/[0-9a-f-]+$/)
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: 'Talent pool: engineers',
            }),
        ).toBeVisible()
    })

    test('search settles into the address after typing', async ({ page }) => {
        await page.goto('/vacancies')
        await page
            .getByRole('searchbox', {
                name: v.filters.search,
            })
            .fill('payments')
        await expect(page).toHaveURL(/q=payments/)
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Senior Full-Stack Engineer')
    })

    test('state, kind and duplicates are selects', async ({ page }) => {
        await page.goto('/vacancies')
        await hydrated(page)
        const filters = page.getByRole('complementary', {
            name: v.filters.label,
        })
        await filters.getByLabel(v.filters.state).selectOption('closed')
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Tessera Pay')
        await expect(rows(page).first()).toContainText(v.badges.closed)
        await filters.getByLabel(v.filters.state).selectOption('open')
        await filters.getByLabel(v.filters.kind).selectOption('general')
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toContainText('Mossgate')
        await filters.getByLabel(v.filters.kind).selectOption('')
        await expect(rows(page)).toHaveCount(7)
        // The Larkfield posting under a second link is marked, and can be hidden.
        await expect(
            rows(page).filter({
                hasText: 'Larkfield',
            }),
        ).toHaveCount(2)
        await expect(
            page.getByRole('link', {
                name: v.badges.duplicate,
            }),
        ).toHaveCount(1)
        await filters.getByLabel(v.filters.duplicates).selectOption('false')
        await expect(page).toHaveURL(/duplicates=false/)
        await expect(
            rows(page).filter({
                hasText: 'Larkfield',
            }),
        ).toHaveCount(1)
    })

    test('pages by the cursor', async ({ page }) => {
        await mockApi.manyVacancies(40)
        await page.goto('/vacancies')
        await expect(rows(page)).toHaveCount(30)
        await expect(
            page.getByRole('status').filter({
                hasText: '30 of 47 vacancies',
            }),
        ).toBeVisible()
        await page
            .getByRole('button', {
                name: v.list.more,
            })
            .click()
        await expect(rows(page)).toHaveCount(47)
        await expect(
            page.getByRole('button', {
                name: v.list.more,
            }),
        ).toHaveCount(0)
    })

    test('an empty base leads to adding; filters that match nothing offer a reset', async ({ page }) => {
        await page.goto('/vacancies?q=nothing-like-this')
        await expect(page.getByText(v.list.nothingFound)).toBeVisible()
        await mockApi.clearVacancies()
        await page.goto('/vacancies')
        await expect(page.getByText(v.list.empty)).toBeVisible()
        await page
            .getByRole('main')
            .getByRole('link', {
                name: v.list.addFirst,
            })
            .click()
        await expect(page).toHaveURL(/\/vacancies\/add$/)
    })

    test('the quick bar adds one link and shows its run', async ({ page }) => {
        await page.goto('/vacancies')
        await page
            .getByRole('textbox', {
                name: v.quickAdd.label,
            })
            .fill('https://jobs.example.com/cobalt/staff-frontend')
        await page
            .getByRole('button', {
                name: v.quickAdd.submit,
                exact: true,
            })
            .click()
        await expect(page).toHaveURL(/\/vacancies\/add\?run=/)
        await expect(item(page, 'jobs.example.com/cobalt/staff-frontend')).toContainText(v.stages.in_catalog)
    })
})

test.describe('adding vacancies', () => {
    test('a batch of links: each item goes its own way', async ({ page }) => {
        await page.goto('/vacancies/add')
        await page.getByLabel(v.add.links.label).fill(
            [
                'https://jobs.example.com/cobalt/staff-frontend',
                'https://jobs.example.com/needs-text/designer-engineer',
                'https://jobs.example.com/quietloop/ai-product-engineer',
                'not a link',
            ].join('\n'),
        )
        await expect(page.getByText('1 line is not a link and is left out: not a link')).toBeVisible()
        await expect(page.getByText('3 links ready.')).toBeVisible()
        await page
            .getByRole('button', {
                name: v.add.submit,
                exact: true,
            })
            .click()
        await expect(page).toHaveURL(/\?run=/)
        await expect(
            page.getByRole('heading', {
                name: 'Intake: 3 vacancies',
            }),
        ).toBeVisible()
        await expect(item(page, 'cobalt/staff-frontend')).toContainText(v.stages.in_catalog)
        await expect(item(page, 'needs-text/designer-engineer')).toContainText(v.stages.needs_text)
        await expect(item(page, 'needs-text/designer-engineer')).toContainText(v.reasons.http_403)
        await expect(item(page, 'quietloop/ai-product-engineer')).toContainText(v.stages.duplicate)
        await expect(
            page.getByRole('status').filter({
                hasText: '1 waits for you',
            }),
        ).toBeVisible()
        // The duplicate leads to the vacancy it repeats.
        await item(page, 'quietloop/ai-product-engineer')
            .getByRole('link', {
                name: 'AI Product Engineer · Quietloop',
            })
            .click()
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: 'AI Product Engineer',
            }),
        ).toBeVisible()
        // The run stays in the address: Back shows it again.
        await page.goBack()
        await expect(item(page, 'cobalt/staff-frontend')).toBeVisible()
    })

    test('a link that cannot be read takes a pasted text', async ({ page }) => {
        await page.goto('/vacancies/add')
        await page.getByLabel(v.add.links.label).fill('https://jobs.example.com/needs-text/designer-engineer')
        await page
            .getByRole('button', {
                name: v.add.submit,
                exact: true,
            })
            .click()
        const row = item(page, 'needs-text/designer-engineer')
        await row
            .getByRole('button', {
                name: 'Paste text: jobs.example.com/needs-text/designer-engineer',
            })
            .click()
        const dialog = page.getByRole('dialog', {
            name: v.attach.title,
        })
        await dialog
            .getByRole('button', {
                name: v.attach.submit,
            })
            .click()
        await expect(dialog.getByText(v.attach.empty)).toBeVisible()
        await dialog
            .getByLabel(v.attach.field)
            .fill('Designer Engineer at Needle. You build the design system in React and TypeScript.')
        await dialog
            .getByRole('button', {
                name: v.attach.submit,
            })
            .click()
        await expect(dialog).toBeHidden()
        await expect(page.getByText(v.progress.attached)).toBeVisible()
        await expect(row).toContainText(v.stages.in_catalog)
        await expect(
            page.getByRole('status').filter({
                hasText: v.progress.finished,
            }),
        ).toBeVisible()
    })

    test('a text that failed to parse is parsed again', async ({ page }) => {
        await page.goto('/vacancies/add')
        await page
            .getByRole('button', {
                name: v.add.modes.text,
            })
            .click()
        await expect(
            page.getByRole('button', {
                name: v.add.modes.text,
            }),
        ).toHaveAttribute('aria-pressed', 'true')
        await page
            .getByRole('button', {
                name: v.add.submit,
                exact: true,
            })
            .click()
        await expect(page.getByText(v.add.errors.noText)).toBeVisible()
        await page.getByLabel(v.add.text.label).fill('Brightwater is hiring a Frontend Engineer. !fail React.')
        await page
            .getByRole('button', {
                name: v.add.submit,
                exact: true,
            })
            .click()
        const row = item(page, 'Text · 55 characters')
        await expect(row).toContainText(v.stages.failed)
        await expect(row).toContainText(v.reasons.model_output_invalid)
        await row
            .getByRole('button', {
                name: 'Parse again: Text · 55 characters',
            })
            .click()
        await expect(row).toContainText(v.stages.in_catalog)
        await expect(row).toContainText('attempt 2')
    })

    test('adds by links or by text, not by a file (D-166)', async ({ page }) => {
        await page.goto('/vacancies/add')
        const modes = page.getByRole('group', {
            name: v.add.modeLabel,
        })
        await expect(modes.getByRole('button')).toHaveText([
            v.add.modes.links,
            v.add.modes.text,
        ])
    })

    test('earlier runs are listed and open again', async ({ page }) => {
        await page.goto('/vacancies/add')
        await expect(page.getByText(v.add.noRuns)).toBeVisible()
        await page.getByLabel(v.add.links.label).fill('https://jobs.example.com/cobalt/staff-frontend')
        await page
            .getByRole('button', {
                name: v.add.submit,
                exact: true,
            })
            .click()
        const runs = page.getByRole('region', {
            name: v.add.runs,
        })
        await expect(runs.getByRole('link')).toHaveCount(1)
        await expect(runs.getByRole('link')).toHaveAttribute('aria-current', 'true')
        await page.goto('/vacancies/add')
        await runs.getByRole('link').click()
        await expect(item(page, 'cobalt/staff-frontend')).toBeVisible()
    })
})

test.describe('the vacancy card', () => {
    test('shows the parsed vacancy: requirements, skills, how to apply, raw text, report', async ({ page }) => {
        const id = await mockApi.vacancyId('Northwind Labs')
        await page.goto(`/vacancies/${id}`)
        await expect(page).toHaveTitle(/Senior Full-Stack Engineer · Northwind Labs/)
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: 'Senior Full-Stack Engineer',
            }),
        ).toBeVisible()
        await expect(
            page.getByText('Remote · EU', {
                exact: true,
            }),
        ).toBeVisible()
        await expect(page.getByText('$6,000 – $8,000 a month')).toBeVisible()

        const table = page.getByRole('table', {
            name: v.card.requirements.caption,
        })
        await expect(table.getByRole('row')).toHaveCount(7)
        const dropped = table.getByRole('row').filter({
            hasText: 'Kafka',
        })
        await expect(dropped).toContainText(v.card.requirements.unverified)
        await expect(page.getByText(/1 requirement is left out of the vacancy/)).toBeVisible()
        // The category codes are spelled out under the table.
        await expect(
            page.getByRole('definition').getByText('Frontend', {
                exact: true,
            }),
        ).toBeVisible()

        const skills = page.getByRole('region', {
            name: v.card.skills.title,
        })
        await expect(skills.getByText(v.card.skills.technology)).toBeVisible()
        await expect(
            skills.getByText('PAYMENTS', {
                exact: false,
            }),
        ).toBeVisible()

        const apply = page.getByRole('region', {
            name: v.card.apply.title,
        })
        await expect(apply.getByText('Form · greenhouse')).toBeVisible()
        await expect(apply.getByText('Resume')).toBeVisible()

        const raw = page.getByRole('region', {
            name: v.card.raw.title,
        })
        const text = raw.getByRole('region', {
            name: v.card.raw.title,
        })
        await expect(text).toBeHidden()
        await raw.getByText(v.card.raw.show).click()
        await expect(text).toBeVisible()
        await expect(text).toContainText('Senior Full-Stack Engineer at Northwind Labs')

        const report = page.getByRole('region', {
            name: v.card.report.title,
        })
        await expect(report).toContainText('mock-model')
        await expect(report).toContainText('Postgres → PostgreSQL')
    })

    test('an older version opens read only, from the list of versions', async ({ page }) => {
        const id = await mockApi.vacancyId('Northwind Labs')
        await page.goto(`/vacancies/${id}`)
        await page
            .getByRole('link', {
                name: /^Version 1/,
            })
            .click()
        await expect(page).toHaveURL(new RegExp(`/vacancies/${id}\\?version=1$`))
        await expect(page.getByText(/^Version 1 of .*, read only$/)).toBeVisible()
        await page
            .getByRole('link', {
                name: v.card.backToCurrent,
            })
            .click()
        await expect(page).toHaveURL(new RegExp(`/vacancies/${id}$`))
        await expect(page.getByText(/read only$/)).toHaveCount(0)
    })

    test('parses again and shows the new version', async ({ page }) => {
        const id = await mockApi.vacancyId('Aldercroft')
        await page.goto(`/vacancies/${id}`)
        const versions = page.getByRole('region', {
            name: v.card.versions.title,
        })
        await expect(versions.getByText(/^Version 2/)).toHaveCount(0)
        await page
            .getByRole('button', {
                name: v.card.reparse.button,
            })
            .click()
        await expect(page.getByText(v.card.reparse.done)).toBeVisible()
        await expect(versions.getByText(/^Version 2/)).toBeVisible()
        // The posting's spelling stays; the catalog's is a hint next to it (D-140).
        await expect(
            page
                .getByRole('region', {
                    name: v.card.skills.title,
                })
                .getByText(/^Postgres/),
        ).toContainText('PostgreSQL')
    })

    test('closes and reopens', async ({ page }) => {
        const id = await mockApi.vacancyId('Harbor & Pine')
        await page.goto(`/vacancies/${id}`)
        await page
            .getByRole('button', {
                name: v.card.close,
                exact: true,
            })
            .click()
        await expect(page.getByText(v.card.closed)).toBeVisible()
        await expect(
            page.getByRole('main').getByText(v.badges.closed, {
                exact: true,
            }),
        ).toBeVisible()
        await page
            .getByRole('button', {
                name: v.card.reopen,
            })
            .click()
        await expect(page.getByText(v.card.reopened)).toBeVisible()
        await page.goto('/vacancies')
        await expect(rows(page)).toHaveCount(7)
    })

    test('a duplicate names the vacancy it repeats', async ({ page }) => {
        await page.goto('/vacancies?q=larkfield')
        await rows(page)
            .first()
            .getByRole('link', {
                name: 'Senior Frontend Engineer, React',
            })
            .click()
        await expect(page.getByText(/^A duplicate of/)).toBeVisible()
        await page
            .getByText(/^A duplicate of/)
            .getByRole('link')
            .click()
        await expect(page.getByText(/^A duplicate of/)).toHaveCount(0)
    })

    test('a vacancy that is not in the base says so', async ({ page }) => {
        await page.goto('/vacancies/00000000-0000-4000-8000-000000000000')
        await expect(page.getByText(v.card.notFound)).toBeVisible()
        await page
            .getByRole('main')
            .getByRole('link', {
                name: v.card.back,
            })
            .click()
        await expect(page).toHaveURL(/\/vacancies$/)
    })
})
