import { type Page } from '@playwright/test'
import { en, expect, test } from './fixtures'

// The pack of an application against the mock (e2e/mock-api/packs.ts): Northwind Labs has a ready
// pack (twelve questions in the form's order, two facts missing, consent and EEO left to the person);
// a new pack moves queued → writing → checking → ready on each read of the packs.

const p = en.pool.pack

async function openApplication(page: Page, title: string, search = '') {
    await page.goto(`/pool${search}`)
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

const answer = (page: Page, label: string) =>
    page
        .getByRole('list', {
            name: p.form.listLabel,
        })
        .getByRole('listitem')
        .filter({
            has: page.getByText(label, {
                exact: true,
            }),
        })

test.describe('the pack', () => {
    test('lists the form in its order with each answer’s source, and copies them', async ({ page, context }) => {
        await context.grantPermissions([
            'clipboard-read',
            'clipboard-write',
        ])
        await openApplication(page, 'Senior Full-Stack Engineer')
        await expect(
            page.getByRole('link', {
                name: /The application form \(greenhouse\)/,
            }),
        ).toHaveAttribute('href', 'https://boards.greenhouse.io/northwind/jobs/4417203#app')
        await expect(
            page.getByRole('link', {
                name: /cv\.example\.com/,
            }),
        ).toBeVisible()
        await expect(page.getByText('7 of 12 answered · 4 left for you')).toBeVisible()
        await expect(answer(page, 'Email')).toContainText(p.sources.profile)
        await expect(answer(page, 'How did you hear about this job?')).toContainText(p.sources.bank)
        await expect(answer(page, 'Why Northwind Labs?')).toContainText(p.sources.generated)
        await expect(answer(page, 'I have read the candidate privacy notice.')).toContainText(p.yourself.consent)
        await expect(answer(page, 'Gender')).toContainText(p.sources.yourself)

        await answer(page, 'Email')
            .getByRole('button', {
                name: 'Copy: Email',
            })
            .click()
        await expect(page.getByText(p.copied).first()).toBeVisible()
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('alex@example.com')

        await page
            .getByRole('button', {
                name: p.form.copyAll,
            })
            .click()
        const all = await page.evaluate(() => navigator.clipboard.readText())
        expect(all.startsWith('First name\nAlex\n\nLast name\nExample\n\nEmail\nalex@example.com')).toBe(true)
        expect(all).not.toContain('Resume')
    })

    test('a missing fact links to its field in the profile', async ({ page }) => {
        await openApplication(page, 'Senior Full-Stack Engineer')
        await expect(page.getByText('Your profile lacks 2 facts this form asks for')).toBeVisible()
        await page
            .getByRole('link', {
                name: 'Add salary expectations to the profile',
            })
            .first()
            .click()
        await expect(page).toHaveURL(/\/profile\?section=applicationFacts&field=applicationFacts\.salary$/)
        await expect(page.locator(':focus')).toHaveAttribute('id', 'f-applicationFacts.salary')
    })

    test('an answer is edited, restored, and kept in the answers bank', async ({ page }) => {
        await openApplication(page, 'Senior Full-Stack Engineer')
        const why = answer(page, 'Why Northwind Labs?')
        await why
            .getByRole('button', {
                name: 'Edit: Why Northwind Labs?',
            })
            .click()
        const field = page.getByLabel('Your text for “Why Northwind Labs?”')
        await expect(field).toBeFocused()
        await field.fill('Payments are the part of a product I know best.')
        await page
            .getByRole('button', {
                name: 'Save: Why Northwind Labs?',
            })
            .click()
        await expect(why).toContainText('Payments are the part of a product I know best.')
        await expect(
            why.getByText(p.edited, {
                exact: true,
            }),
        ).toBeVisible()

        await why
            .getByRole('button', {
                name: 'Keep in the answers bank: Why Northwind Labs?',
            })
            .click()
        await expect(page.getByText('Kept in your answers bank (profile v4).')).toBeVisible()
        await expect(why.getByText(p.keptBadge)).toBeVisible()

        await why
            .getByRole('button', {
                name: 'Restore Tailor’s text: Why Northwind Labs?',
            })
            .click()
        await expect(why).toContainText('Northwind Labs builds the payments product')
        await expect(
            why.getByText(p.edited, {
                exact: true,
            }),
        ).toBeHidden()
    })

    test('the texts with their lengths, the e-mail opened in the mail app', async ({ page }) => {
        await openApplication(page, 'Senior Full-Stack Engineer')
        await page
            .getByRole('link', {
                name: p.tabs.texts,
            })
            .click()
        await expect(page).toHaveURL(/\?pack=texts$/)
        await expect(
            page.getByRole('heading', {
                name: p.texts.coverLetter,
            }),
        ).toBeVisible()
        const mail = page.getByRole('link', {
            name: p.texts.openMail,
        })
        const href = (await mail.getAttribute('href')) ?? ''
        expect(href.startsWith('mailto:?subject=Senior%20Full-Stack%20Engineer')).toBe(true)
        expect(new URLSearchParams(href.split('?')[1]).get('body')).toContain('My CV:\nhttps://cv.example.com/')
        const letter = page.getByRole('link', {
            name: p.texts.letterPdfFor,
        })
        const pdf = await page.request.get((await letter.getAttribute('href')) ?? '')
        expect(pdf.headers()['content-type']).toBe('application/pdf')
        expect(pdf.headers()['content-disposition']).toContain('Cover-Letter.pdf')
        await expect(page.getByText(/^\d+ of 600 characters, the link aside$/)).toBeVisible()
        await expect(page.getByText(/^\d+ of 300 characters$/)).toBeVisible()
        // A reload keeps the part that was open.
        await page.reload()
        await expect(
            page.getByRole('link', {
                name: p.tabs.texts,
            }),
        ).toHaveAttribute('aria-current', 'true')
    })

    test('a pack is made and followed until it is ready', async ({ page }) => {
        await openApplication(page, 'AI Product Engineer')
        await expect(page.getByText(p.none)).toBeVisible()
        await page
            .getByRole('button', {
                name: p.make,
            })
            .click()
        await expect(page.getByText(p.started)).toBeVisible()
        await expect(
            page.getByRole('status').filter({
                hasText: /^Materials, version 1: /,
            }),
        ).toBeVisible()
        await expect(
            page.getByRole('link', {
                name: 'Form answers · 12',
            }),
        ).toBeVisible({
            timeout: 15_000,
        })
        await expect(page.getByText(p.noCv)).toBeVisible()
    })

    test('without a vacancy there is no pack', async ({ page }) => {
        await openApplication(page, 'Cobalt — Staff Frontend Engineer')
        await expect(page.getByText(p.noVacancy)).toBeVisible()
        await expect(
            page.getByRole('button', {
                name: p.make,
            }),
        ).toBeDisabled()
    })
})
