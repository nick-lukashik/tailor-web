import { type Locator, type Page } from '@playwright/test'
import { en, expect, mockApi, test } from './fixtures'

// The base CV and the CV rules of the profile (D-162, D-163, D-179) against the mock: the seed's base
// CV has Acme Print (c1, c3, c2) and Botlab (c4); an uploaded file always reads into the same invented
// structure (e2e/mock-api/base-cv.ts) with one case it proposes, "Moved the payment retries to a queue".

const text = en.profile
const b = text.baseCv
const fields = text.fields

const saveBar = (page: Page) =>
    page.getByRole('region', {
        name: text.save.region,
    })
const save = (page: Page) =>
    saveBar(page)
        .getByRole('button', {
            name: text.save.save,
        })
        .click()
const cases = (scope: Page | Locator) =>
    scope
        .getByRole('group', {
            name: new RegExp(`^${fields.baseCv.employments.caseIds._}`),
        })
        .getByRole('listitem')
const upload = (page: Page, name: string, body: string) =>
    page.getByLabel(b.upload).setInputFiles({
        name,
        mimeType: name.endsWith('.pdf') ? 'application/pdf' : 'application/x-tex',
        buffer: Buffer.from(body),
    })

test.describe('profile: the base CV', () => {
    test('shows its structure; cases move, leave and come back; save keeps the order', async ({ page }) => {
        await page.goto('/profile?lang=en&section=baseCv')
        await expect(page.getByLabel(fields.baseCv.title._)).toHaveValue('Senior Full-Stack Engineer')
        await page
            .getByRole('button', {
                name: /^Acme Print/,
            })
            .click()
        await expect(cases(page)).toHaveText([
            /Rebuilt the checkout on React/,
            /Cut page load time in half/,
            /Split the order service out of the monolith/,
        ])
        await page
            .getByRole('button', {
                name: 'Move Cut page load time in half up',
            })
            .click()
        await page
            .getByRole('button', {
                name: 'Remove Split the order service out of the monolith',
            })
            .click()
        await expect(cases(page)).toHaveCount(2)
        await page.getByLabel(text.caseRefs.add).selectOption({
            label: 'Split the order service out of the monolith',
        })
        await page
            .getByRole('group', {
                name: new RegExp(`^${fields.baseCv.employments.caseIds._}`),
            })
            .getByRole('button', {
                name: text.controls.add,
            })
            .click()
        await save(page)
        await expect(page.getByText('Saved: version 4')).toBeVisible()
        const { document } = await mockApi.profile()
        expect(document.baseCv.employments[0]).toEqual({
            employmentId: 'acme',
            caseIds: [
                'c3',
                'c1',
                'c2',
            ],
        })
    })

    test('a .tex is read into the form: the proposed case is taken, then saved', async ({ page }) => {
        await page.goto('/profile?lang=en&section=baseCv')
        await upload(page, 'alex-example-cv.tex', '\\section{Experience}')
        const review = page.getByRole('region', {
            name: 'From alex-example-cv.tex',
        })
        await expect(review).toContainText('2 jobs and 3 skill rows.')
        await expect(review).toContainText('3 cases for 3 bullets')
        await expect(review).toContainText('1 of them is worded differently: the CV prints the case’s text.')
        await expect(review.getByLabel('Moved the payment retries to a queue')).toBeChecked()
        await review
            .getByRole('button', {
                name: b.review.apply,
            })
            .click()
        await expect(page.getByText(b.review.applied)).toBeVisible()
        await expect(page.getByLabel(fields.baseCv.title._)).toHaveValue('Senior Full-Stack Engineer (Payments)')
        await save(page)
        await expect(page.getByText('Saved: version 4')).toBeVisible()
        const { document } = await mockApi.profile()
        expect(document.baseCv.employments[0]?.caseIds).toEqual([
            'c3',
            'c1',
            'c-queue',
        ])
        expect(document.cases.map(item => item.id)).toContain('c-queue')
    })

    test('a proposed case left out leaves the base CV too; a PDF says what it loses', async ({ page }) => {
        await page.goto('/profile?lang=en&section=baseCv')
        await upload(page, 'cv.pdf', '%PDF-1.4 invented')
        const review = page.getByRole('region', {
            name: 'From cv.pdf',
        })
        await expect(review).toContainText('A PDF has no bold')
        await review.getByLabel('Moved the payment retries to a queue').uncheck()
        await review
            .getByRole('button', {
                name: b.review.apply,
            })
            .click()
        await save(page)
        await expect(page.getByText('Saved: version 4')).toBeVisible()
        const { document } = await mockApi.profile()
        expect(document.baseCv.employments[0]?.caseIds).toEqual([
            'c3',
            'c1',
        ])
        expect(document.cases.map(item => item.id)).not.toContain('c-queue')
    })

    test('a file it cannot read is said, and so is the wrong kind', async ({ page }) => {
        await page.goto('/profile?lang=en&section=baseCv')
        await upload(page, 'notes.docx', 'notes')
        await expect(page.getByText(b.errors.kind)).toBeVisible()
        await upload(page, 'scan.pdf', '!unreadable')
        await expect(
            page.getByRole('alert').filter({
                hasText: 'The file could not be read: ',
            }),
        ).toBeVisible()
    })

    test('the preview shows what the saved base CV prints', async ({ page }) => {
        await page.goto('/profile?lang=en&section=baseCv')
        await page
            .getByRole('button', {
                name: b.preview.show,
            })
            .click()
        const preview = page.getByRole('region', {
            name: b.preview.label,
        })
        await expect(preview).toContainText('Saved version 3')
        await expect(preview).toContainText('Senior Full-Stack Engineer')
        await expect(preview.getByRole('listitem')).toContainText([
            'Rebuilt the checkout on React, described at full length for the seed profile.',
        ])
        await expect(preview).toContainText('2021-03 – Present')
    })
})

test.describe('profile: the CV rules', () => {
    test('the rules and the pages are set in one place and saved', async ({ page }) => {
        await page.goto('/profile?lang=en&section=cvRules')
        const prompt = page.getByLabel(fields.cvRules.prompt._)
        await expect(prompt).not.toHaveValue('')
        await page.getByLabel(fields.cvRules.title._).fill('The vacancy’s role with my level.')
        await page
            .getByRole('switch', {
                name: fields.cvRules.fillPages._,
            })
            .click()
        await page.getByLabel(fields.settings.maxPages._).fill('1')
        await save(page)
        await expect(page.getByText('Saved: version 4')).toBeVisible()
        const { document } = await mockApi.profile()
        expect(document.cvRules).toMatchObject({
            title: 'The vacancy’s role with my level.',
            fillPages: false,
        })
        expect(document.settings.maxPages).toBe(1)
    })

    test('before the first save the rules are the backend’s defaults', async ({ page }) => {
        await mockApi.clearProfile()
        await page.goto('/profile?lang=en&section=cvRules')
        await expect(page.getByLabel(fields.cvRules.prompt._)).toHaveValue(/^Every bullet is one of my cases/)
        await expect(
            page.getByRole('switch', {
                name: fields.cvRules.fillPages._,
            }),
        ).toBeChecked()
    })
})
