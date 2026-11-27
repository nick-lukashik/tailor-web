import { type Page } from '@playwright/test'
import { en, expect, mockApi, test } from './fixtures'

const a = en.agenda
const today = en.today

const list = (page: Page, name: string) =>
    page.getByRole('list', {
        name,
    })

test.describe('the day', () => {
    test('/ opens the day: what to apply to, interviews, tasks and the links waiting for a text', async ({ page }) => {
        await page.goto('/')
        await expect(page).toHaveURL(/\/today$/)
        await expect(
            page.getByRole('banner').getByRole('link', {
                name: en.nav.today,
            }),
        ).toHaveAttribute('aria-current', 'page')
        // No daily limits (D-158): the whole triaged queue, nothing held back for another day.
        await expect(list(page, today.apply.listLabel).getByRole('listitem')).toHaveCount(2)
        await expect(list(page, today.apply.listLabel)).toContainText('AI Product Engineer')
        await expect(page.getByRole('meter')).toHaveCount(0)
        await expect(page.getByText(today.apply.lead)).toBeVisible()
        // Northwind's HR screen is today at 16:00 Berlin time; its tech interview is tomorrow.
        await expect(page.getByText('Recruiter call on Google Meet; the link is in the mail.')).toBeVisible()
        await expect(page.getByText('2 links wait for a text.')).toBeVisible()
        await page
            .getByRole('link', {
                name: today.needsText.open,
            })
            .click()
        await expect(page).toHaveURL(/\/pool\/needs-text$/)
    })

    test('each row says what of it is ready; the materials open once the CV is built', async ({ page }) => {
        const r = en.pool.readiness
        const state = (part: keyof typeof r.parts, value: keyof typeof r.states) =>
            r.item.replace('{part}', r.parts[part]).replace('{state}', r.states[value])
        const name = 'AI Product Engineer, Quietloop'
        await page.goto('/today')
        const row = list(page, today.apply.listLabel).getByRole('listitem').filter({
            hasText: 'AI Product Engineer',
        })
        await expect(row).toContainText(state('cv', 'none'))
        await expect(row).toContainText(state('answers', 'none'))
        await expect(row).toContainText(state('letters', 'none'))
        // No CV yet: no way into materials that cannot be made (D-159); the title leads to the application.
        await expect(
            page.getByRole('link', {
                name: `${today.apply.openPack}: ${name}`,
            }),
        ).toHaveCount(0)
        await row
            .getByRole('link', {
                name: /AI Product Engineer/,
            })
            .click()
        await expect(page).toHaveURL(/\/pool\/[0-9a-f-]{36}$/)
        await page
            .getByRole('button', {
                name: en.pool.cv.make,
            })
            .click()
        await expect(page.getByTitle('CV version 1, a preview')).toBeVisible({
            timeout: 20_000,
        })
        await page.goto('/today')
        await expect(row).toContainText(state('cv', 'ready'))
        await expect(
            page.getByRole('link', {
                name: `${today.apply.openPack}: ${name}`,
            }),
        ).toHaveAttribute('href', /#pack-title$/)
    })

    test('marks an application applied, then takes it back', async ({ page }) => {
        await page.goto('/today')
        const name = 'AI Product Engineer, Quietloop'
        await page
            .getByRole('button', {
                name: `Mark applied: ${name}`,
            })
            .click()
        await expect(page.getByText(new RegExp(`^${name}: applied at \\d{2}:\\d{2}`))).toBeVisible()
        await expect(
            page.getByRole('button', {
                name: `Mark applied: ${name}`,
            }),
        ).toHaveCount(0)
        await page
            .getByRole('button', {
                name: today.apply.undo,
            })
            .click()
        await expect(page.getByText(`${name} is back to “${en.pool.statuses.to_apply}”.`)).toBeVisible()
        await expect(list(page, today.apply.listLabel)).toContainText('AI Product Engineer')
    })

    test('a quiet application asks for a follow-up; following up starts the count again', async ({ page }) => {
        await mockApi.quietNorthwind()
        await page.goto('/today')
        const quiet = list(page, today.followUps.listLabel)
        await expect(quiet).toContainText('Senior Full-Stack Engineer')
        await expect(quiet).toContainText('quiet for 21 days')
        await page
            .getByRole('button', {
                name: `${today.followUps.wrote}: Senior Full-Stack Engineer, Northwind Labs`,
            })
            .click()
        await expect(
            page.getByText('Senior Full-Stack Engineer, Northwind Labs: the count starts again.'),
        ).toBeVisible()
        await expect(page.getByText(today.followUps.empty)).toBeVisible()
    })

    test('a mail task done leaves the day', async ({ page }) => {
        await page.goto('/today')
        const ask = 'A recorded video interview, three questions'
        await expect(page.getByText(ask)).toBeVisible()
        await page
            .getByRole('button', {
                name: `Done: ${ask}`,
            })
            .click()
        await expect(page.getByText(ask)).toBeHidden()
    })
})

test.describe('the funnel', () => {
    test('weeks in a table and a chart, the sheet’s figures beside Tailor’s, the estimate apart', async ({ page }) => {
        await page.goto('/pool/funnel')
        const table = page.getByRole('table', {
            name: a.funnel.table.caption,
        })
        // Six weeks up to this one.
        await expect(table.getByRole('row')).toHaveCount(7)
        await expect(table).toContainText(a.funnel.table.current)
        await expect(table).toContainText('sheet 10 · Tailor 0')
        await expect(page.getByText('Sep–Nov (estimate)')).toBeVisible()
        // Each column says its week and count, on focus as on hover.
        const columns = page.getByRole('img', {
            name: /^Week of .*: \d+ applications?/,
        })
        await expect(columns).toHaveCount(6)
        await columns.nth(3).focus()
        await expect(columns.nth(3)).toBeFocused()
    })
})

test.describe('interviews', () => {
    test('upcoming and past; an edit moves the application on', async ({ page }) => {
        await page.goto('/pool/interviews')
        await expect(
            page.getByRole('heading', {
                name: a.interviews.upcoming,
            }),
        ).toBeVisible()
        await expect(list(page, a.interviews.upcoming).getByRole('listitem')).toHaveCount(2)
        await expect(list(page, a.interviews.past)).toContainText('They wanted more Kafka.')
        await list(page, a.interviews.upcoming)
            .getByRole('button', {
                name: 'Edit the interview: Senior Full-Stack Engineer, Northwind Labs',
            })
            .first()
            .click()
        const dialog = page.getByRole('dialog', {
            name: a.interviews.form.editTitle,
        })
        await dialog.getByLabel(a.interviews.form.result).selectOption({
            label: a.results.passed,
        })
        await dialog.getByLabel(a.interviews.form.next).fill('A tech interview on Thursday.')
        await dialog
            .getByRole('button', {
                name: a.interviews.form.save,
            })
            .click()
        await expect(dialog).toBeHidden()
        await expect(page.getByText(`The application is now “${en.pool.statuses.hr}”.`)).toBeVisible()
        await expect(page.getByText('A tech interview on Thursday.')).toBeVisible()
    })

    test('an interview is added on its application, and a wrong end is said at the field', async ({ page }) => {
        await page.goto('/pool')
        await page
            .getByRole('link', {
                name: 'Senior Frontend Engineer, React',
                exact: true,
            })
            .click()
        await page
            .getByRole('button', {
                name: a.interviews.block.add,
            })
            .click()
        const dialog = page.getByRole('dialog', {
            name: a.interviews.form.addTitle,
        })
        await dialog.getByLabel(a.interviews.form.day).fill('2026-12-02')
        await dialog.getByLabel(a.interviews.form.time).fill('15:00')
        await dialog.getByLabel(a.interviews.form.endTime).fill('14:00')
        await dialog
            .getByRole('button', {
                name: a.interviews.form.add,
            })
            .click()
        await expect(dialog.getByText(a.interviews.form.endBeforeStart)).toBeVisible()
        await expect(dialog.getByLabel(a.interviews.form.endTime)).toBeFocused()
        await dialog.getByLabel(a.interviews.form.endTime).fill('16:00')
        await dialog.getByLabel(a.interviews.form.stage).selectOption({
            label: a.stages.final,
        })
        await dialog
            .getByRole('button', {
                name: a.interviews.form.add,
            })
            .click()
        await expect(dialog).toBeHidden()
        const block = page.getByRole('region', {
            name: a.interviews.block.title,
        })
        await expect(block).toContainText(a.stages.final)
        await expect(block).toContainText('03:00 PM–04:00 PM')
    })
})

test.describe('mail tasks', () => {
    test('a task on its own: added, done, reopened', async ({ page }) => {
        await page.goto('/pool/tasks')
        await expect(list(page, a.tasks.listLabel).getByRole('listitem')).toHaveCount(2)
        await page
            .getByRole('button', {
                name: a.tasks.add,
            })
            .click()
        const dialog = page.getByRole('dialog', {
            name: a.tasks.form.addTitle,
        })
        await dialog
            .getByRole('button', {
                name: a.tasks.form.add,
            })
            .click()
        await expect(dialog.getByText(a.tasks.form.askRequired)).toBeVisible()
        await dialog.getByLabel(a.tasks.form.ask).fill('A form about relocation')
        await dialog.getByLabel(a.tasks.form.company).fill('Example Corp')
        await dialog.getByLabel(a.tasks.form.link).fill('mail.example.com')
        await dialog
            .getByRole('button', {
                name: a.tasks.form.add,
            })
            .click()
        await expect(dialog.getByText(a.tasks.form.linkInvalid)).toBeVisible()
        await dialog.getByLabel(a.tasks.form.link).fill('https://mail.example.com/m/1')
        await dialog
            .getByRole('button', {
                name: a.tasks.form.add,
            })
            .click()
        await expect(dialog).toBeHidden()
        const tasks = list(page, a.tasks.listLabel)
        await expect(tasks.getByRole('listitem')).toHaveCount(3)
        await expect(tasks).toContainText('Example Corp')
        await page
            .getByRole('button', {
                name: 'Done: A form about relocation',
            })
            .click()
        await expect(tasks.getByRole('listitem')).toHaveCount(2)
        await page
            .getByRole('link', {
                name: /^All \d+$/,
            })
            .click()
        await expect(page).toHaveURL(/\/pool\/tasks\?show=all$/)
        await page
            .getByRole('button', {
                name: 'Reopen: A form about relocation',
            })
            .click()
        await expect(page.getByText(`“A form about relocation” is now “${a.taskStatuses.todo}”.`)).toBeVisible()
    })
})

test.describe('links waiting for a text', () => {
    test('the text pasted in place; the link leaves the list', async ({ page }) => {
        await page.goto('/pool/needs-text')
        const links = list(page, a.needsText.listLabel)
        await expect(links.getByRole('listitem')).toHaveCount(2)
        // The one an application waits on comes first.
        await expect(links.getByRole('listitem').first()).toContainText('Cobalt')
        await page
            .getByRole('button', {
                name: /^Paste the text: jobs\.example\.com\/cobalt/,
            })
            .click()
        const dialog = page.getByRole('dialog', {
            name: en.vacancies.attach.title,
        })
        await dialog.getByLabel(en.vacancies.attach.field).fill('Staff Frontend Engineer at Cobalt. React, TypeScript.')
        await dialog
            .getByRole('button', {
                name: en.vacancies.attach.submit,
            })
            .click()
        await expect(page.getByText(a.needsText.attached)).toBeVisible()
        await expect(links.getByRole('listitem')).toHaveCount(1)
    })
})

test.describe('settings', () => {
    test('a value out of range is said at its field; a good one is saved', async ({ page }) => {
        await page.goto('/pool/settings')
        const days = page.getByLabel(a.settings.followUpDays)
        await expect(days).toHaveValue('10')
        await days.fill('0')
        await page
            .getByRole('button', {
                name: a.settings.save,
            })
            .click()
        await expect(
            page.getByText('1 to 90.', {
                exact: true,
            }),
        ).toBeVisible()
        await expect(days).toBeFocused()
        await expect(page.getByText(a.settings.goals.title)).toBeVisible()
        // No daily limits (D-158).
        await expect(page.getByLabel('Group A')).toHaveCount(0)
        await days.fill('7')
        await page
            .getByRole('button', {
                name: a.settings.save,
            })
            .click()
        await expect(page.getByText(a.settings.saved)).toBeVisible()
        expect((await mockApi.requests()).filter(received => received.method === 'PATCH')).toHaveLength(1)
    })
})
