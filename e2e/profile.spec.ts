import { readFileSync, writeFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { type Locator, type Page } from '@playwright/test'
import { SECTIONS, type Section } from '../src/lib/profile/document'
import { animationsDone, en, expect, mockApi, ru, test } from './fixtures'

// The Profile screen against the mock's seed (e2e/mock-api/seed.ts): Alex Example,
// two employments (Acme Print, Botlab), five cases, saved three times.

const text = en.profile
const WCAG = [
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
]

const nav = (page: Page) =>
    page.getByRole('navigation', {
        name: text.nav.label,
    })
const openSection = (page: Page, section: Section, catalog = en) =>
    page
        .getByRole('navigation', {
            name: catalog.profile.nav.label,
        })
        .getByRole('link', {
            name: new RegExp(`^${catalog.profile.sections[section].title}`),
        })
        .click()
const field = (page: Page, name: string): Locator =>
    page
        .getByRole('textbox', {
            name,
            exact: true,
        })
        .first()
const button = (page: Page | Locator, name: string | RegExp) =>
    page.getByRole('button', {
        name,
    })
/** The header of a card that opens, by the start of its title. */
const card = (page: Page, title: string) =>
    page.getByRole('button', {
        name: new RegExp(`^${title}`),
    })
const saveBar = (page: Page) =>
    page.getByRole('region', {
        name: text.save.region,
    })
const save = (page: Page) => button(saveBar(page), text.save.save).click()
const savedToast = (page: Page, version: number) => page.getByText(`Saved: version ${version}`)
const axe = async (page: Page) => {
    await animationsDone(page)
    return (
        await new AxeBuilder({
            page,
        })
            .withTags(WCAG)
            .analyze()
    ).violations
}

test.describe('profile: the form', () => {
    test('shows the saved profile: sections with counts, the person, the version', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: text.heading,
            }),
        ).toBeVisible()
        await expect(nav(page).getByRole('link')).toHaveCount(SECTIONS.length)
        await expect(
            nav(page).getByRole('link', {
                name: /^Experience/,
            }),
        ).toContainText('2')
        await expect(
            nav(page).getByRole('link', {
                name: /^Cases/,
            }),
        ).toContainText('5')
        await expect(field(page, text.fields.person.names.firstName._)).toHaveValue('Alex')
        await expect(field(page, text.fields.person.email._)).toHaveValue('alex@example.com')
        await expect(saveBar(page)).toContainText(text.save.clean)
        await expect(saveBar(page)).toContainText('Version 3')
        await expect(button(saveBar(page), text.save.save)).toBeDisabled()
    })

    test('an edit is unsaved until Save; Save sends the version it started from', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'career')
        await field(page, text.fields.career.headline._).fill('Staff Engineer')
        await expect(saveBar(page)).toContainText('Unsaved changes: Career')
        await expect(
            nav(page).getByRole('img', {
                name: text.nav.changed,
            }),
        ).toHaveCount(1)
        // Leaving now would lose the edit: the browser is asked to warn.
        expect(
            await page.evaluate(() => {
                const event = new Event('beforeunload', {
                    cancelable: true,
                })
                window.dispatchEvent(event)
                return event.defaultPrevented
            }),
        ).toBe(true)

        await save(page)
        await expect(savedToast(page, 4)).toBeVisible()
        await expect(saveBar(page)).toContainText('Version 4')
        await expect(saveBar(page)).toContainText(text.save.clean)
        const put = (await mockApi.requests()).find(request => request.method === 'PUT')
        expect(put?.path).toBe('/api/v1/profile')
        expect((await mockApi.profile()).document.career.headline).toBe('Staff Engineer')
        expect(
            await page.evaluate(() => {
                const event = new Event('beforeunload', {
                    cancelable: true,
                })
                window.dispatchEvent(event)
                return event.defaultPrevented
            }),
        ).toBe(false)
    })

    test('Discard brings the saved version back, after a confirmation', async ({ page }) => {
        await page.goto('/profile?lang=en')
        const firstName = field(page, text.fields.person.names.firstName._)
        await firstName.fill('Changed')
        await button(saveBar(page), text.save.discard).click()
        const dialog = page.getByRole('dialog', {
            name: text.save.discardTitle,
        })
        await button(dialog, text.save.keepEditing).click()
        await expect(firstName).toHaveValue('Changed')
        await button(saveBar(page), text.save.discard).click()
        await button(dialog, text.save.discardConfirm).click()
        await expect(firstName).toHaveValue('Alex')
        await expect(saveBar(page)).toContainText(text.save.clean)
    })

    test('switches, selects, tags and repeatable items edit the document', async ({ page }) => {
        await page.goto('/profile?lang=en')
        // A repeatable item: add a link, move it up, remove another.
        const links = page.getByRole('region', {
            name: text.fields.person.links._,
        })
        await button(links, text.fields.person.links._add).click()
        await links
            .getByRole('textbox', {
                name: text.fields.person.links.url._,
            })
            .nth(2)
            .fill('https://www.linkedin.com/in/example')
        await links
            .getByRole('combobox', {
                name: text.fields.person.links.kind._,
            })
            .nth(2)
            .selectOption('linkedin')
        await button(links, /^Move .* up$/)
            .nth(2)
            .click()
        await button(links, /^Move .* up$/)
            .nth(1)
            .click()
        await button(links, 'Remove https://github.com/example').click()
        // A tag input: Enter adds, the chip's button removes.
        const residence = field(page, text.fields.person.residence._)
        await residence.fill('Spain')
        await residence.press('Enter')
        await button(page, 'Remove Portugal').click()
        // A switch, in another section.
        await openSection(page, 'settings')
        await page
            .getByRole('switch', {
                name: text.fields.settings.cvShowPhone._,
            })
            .click()
        await page
            .getByRole('combobox', {
                name: text.fields.settings.factsMode._,
            })
            .selectOption('free')
        // The number of pages stands with the CV rules now (e2e/base-cv.spec.ts).
        await expect(
            page.getByRole('spinbutton', {
                name: text.fields.settings.maxPages._,
            }),
        ).toHaveCount(0)

        await save(page)
        await expect(savedToast(page, 4)).toBeVisible()
        const { document } = await mockApi.profile()
        expect(document.person.links.map(link => link.kind)).toEqual([
            'linkedin',
            'website',
        ])
        expect(document.person.residence).toEqual([
            'Spain',
        ])
        expect(document.settings).toMatchObject({
            cvShowPhone: false,
            factsMode: 'free',
        })
    })

    test('an employment opens as a card; renaming its id takes its cases along', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'employments')
        const acme = card(page, 'Acme Print')
        await expect(acme).toHaveAttribute('aria-expanded', 'false')
        await acme.click()
        await field(page, text.fields.employments.id._).fill('acme-print')
        // No AI-only switch any more (D-161): every job is in every CV.
        await expect(
            page.getByRole('switch', {
                name: /AI/,
            }),
        ).toHaveCount(0)
        // A bullet of the fixed list.
        await button(page, text.fields.employments.fixedBullets._add).click()
        await page
            .getByRole('textbox', {
                name: `${text.fields.employments.fixedBullets._} 1`,
            })
            .fill('Led the checkout team.')
        await save(page)
        await expect(savedToast(page, 4)).toBeVisible()
        const { document } = await mockApi.profile()
        expect(document.employments[0]).toMatchObject({
            id: 'acme-print',
            fixedBullets: [
                'Led the checkout team.',
            ],
        })
        expect(document.cases.map(item => item.employmentId)).toEqual([
            'acme-print',
            'acme-print',
            'acme-print',
            'botlab',
            'botlab',
        ])
    })
})

test.describe('profile: forgiving controls', () => {
    test('a removed item can be taken back from the toast', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'cases')
        await button(page, 'Remove Split the order service out of the monolith').click()
        await expect(card(page, 'Split the order service')).toBeHidden()
        const toast = page.getByRole('listitem').filter({
            hasText: 'Removed: Split the order service out of the monolith',
        })
        await expect(toast).toBeVisible()
        expect(await axe(page)).toEqual([])
        await button(toast, text.undo.action).click()
        // Back at its place, and nothing differs from the saved profile.
        await expect(card(page, 'Split the order service')).toBeVisible()
        await expect(saveBar(page)).toContainText(text.save.clean)
    })

    test('the section is in the address: a reload and Back keep it', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'skills')
        await expect(page).toHaveURL(/[?&]section=skills/)
        await openSection(page, 'voice')
        await page.goBack()
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: text.sections.skills.title,
            }),
        ).toBeVisible()
        await page.reload()
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: text.sections.skills.title,
            }),
        ).toBeVisible()
    })

    test('Ctrl+S saves; a text field drops the spaces around what was typed', async ({ page }) => {
        await page.goto('/profile?lang=en&section=career')
        const headline = field(page, text.fields.career.headline._)
        await headline.fill('  Staff Engineer  ')
        await headline.blur()
        await expect(headline).toHaveValue('Staff Engineer')
        await headline.press('Control+s')
        await expect(savedToast(page, 4)).toBeVisible()
        expect((await mockApi.profile()).document.career.headline).toBe('Staff Engineer')
    })

    test('what the backend refuses is said in Russian on a Russian page', async ({ page }) => {
        await page.goto('/profile?lang=ru')
        const email = field(page, ru.profile.fields.person.email._)
        await email.fill('not-an-email')
        await button(
            saveBar(page).or(
                page.getByRole('region', {
                    name: ru.profile.save.region,
                }),
            ),
            ru.profile.save.save,
        ).click()
        await expect(email).toHaveAccessibleDescription(ru.profile.issues.email)
    })

    test('a case names its categories: the code and what it stands for', async ({ page }) => {
        await page.goto('/profile?lang=en&section=cases')
        await card(page, 'Rebuilt the checkout on React').click()
        await expect(
            page.getByRole('spinbutton', {
                name: `FE ${text.categories.FE}`,
            }),
        ).toHaveValue('5')
        await expect(
            page.getByRole('combobox', {
                name: text.cases.category,
            }),
        ).toContainText(`AR · ${text.categories.AR}`)
    })
})

test.describe('profile: cases', () => {
    test('are grouped by employment and narrowed by technology, category and text', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'cases')
        const acme = page.getByRole('region', {
            name: 'Acme Print',
        })
        const botlab = page.getByRole('region', {
            name: 'Botlab',
        })
        await expect(acme.getByRole('listitem')).toHaveCount(3)
        await expect(botlab.getByRole('listitem')).toHaveCount(2)
        await expect(page.getByText('5 of 5 shown')).toBeVisible()

        await page
            .getByRole('combobox', {
                name: text.cases.technology,
            })
            .selectOption('Redis')
        await expect(page.getByText('1 of 5 shown')).toBeVisible()
        await expect(card(page, 'Cut page load time in half')).toBeVisible()
        await expect(botlab).toBeHidden()

        await button(page, text.cases.reset).click()
        await page
            .getByRole('combobox', {
                name: text.cases.category,
            })
            .selectOption('AI')
        await expect(page.getByText('2 of 5 shown')).toBeVisible()
        await expect(acme).toBeHidden()

        await button(page, text.cases.reset).click()
        await page
            .getByRole('searchbox', {
                name: text.cases.search,
            })
            .fill('monolith')
        await expect(page.getByText('1 of 5 shown')).toBeVisible()
    })

    test('a bullet is edited in an open case; a new case lands in its employment', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'cases')
        await card(page, 'Rebuilt the checkout on React').click()
        await field(page, text.fields.cases.variants.full._).fill('Rebuilt the checkout on React and cut its errors.')
        await expect(saveBar(page)).toContainText('Unsaved changes: Cases')

        await button(page, 'Add case to Botlab').click()
        await page
            .getByRole('textbox', {
                name: text.fields.cases.id._,
                exact: true,
            })
            .last()
            .fill('c6')
        await page
            .getByRole('textbox', {
                name: text.fields.cases.title._,
                exact: true,
            })
            .last()
            .fill('Wrote the prompt library')
        for (const variant of [
            text.fields.cases.variants.full._,
            text.fields.cases.variants.compact._,
            text.fields.cases.variants.minimal._,
        ]) {
            await page
                .getByRole('textbox', {
                    name: variant,
                    exact: true,
                })
                .last()
                .fill('Wrote the prompt library.')
        }
        await save(page)
        await expect(savedToast(page, 4)).toBeVisible()
        const { document } = await mockApi.profile()
        expect(document.cases[0]?.variants.full).toBe('Rebuilt the checkout on React and cut its errors.')
        expect(document.cases.map(item => `${item.id}@${item.employmentId}`)).toEqual([
            'c1@acme',
            'c2@acme',
            'c3@acme',
            'c4@botlab',
            'c5@botlab',
            'c6@botlab',
        ])
    })

    test('a case moves among the cases of its employment', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'cases')
        await button(page, 'Move Cut page load time in half up').click()
        // Focus goes with the case.
        await expect(button(page, 'Move Cut page load time in half up')).toBeFocused()
        await save(page)
        await expect(savedToast(page, 4)).toBeVisible()
        expect((await mockApi.profile()).document.cases.map(item => item.id)).toEqual([
            'c1',
            'c3',
            'c2',
            'c4',
            'c5',
        ])
    })
})

test.describe('profile: what the backend refuses', () => {
    test('a 400 marks the field, counts it in its section and focuses it; fixing it clears it', async ({ page }) => {
        await page.goto('/profile?lang=en')
        const email = field(page, text.fields.person.email._)
        await email.fill('not-an-email')
        await save(page)
        await expect(page.getByText('Not saved: 1 problem')).toBeVisible()
        await expect(email).toHaveAttribute('aria-invalid', 'true')
        await expect(email).toBeFocused()
        // Said in the reader's language, not in the backend's words.
        await expect(email).toHaveAccessibleDescription(text.issues.email)
        await expect(
            nav(page).getByRole('link', {
                name: /^Person/,
            }),
        ).toContainText('1 problem')
        await expect(
            page.getByRole('region', {
                name: text.problems.title,
            }),
        ).toContainText('person.email')
        expect(await axe(page)).toEqual([])
        // Nothing was saved.
        expect((await mockApi.profile()).version).toBe(3)

        await email.fill('alex@example.com')
        await expect(email).not.toHaveAttribute('aria-invalid', 'true')
        await expect(
            page.getByRole('region', {
                name: text.problems.title,
            }),
        ).toBeHidden()
    })

    test('the first refused field is opened wherever it is: another section, inside a closed item', async ({
        page,
    }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'cases')
        await card(page, 'Split the order service').click()
        const title = field(page, text.fields.cases.title._)
        await title.fill('')
        // Close it and go elsewhere: Save must bring the person back to it.
        await card(page, text.controls.untitled).click()
        await openSection(page, 'person')
        await save(page)
        await expect(page.getByText('Not saved: 1 problem')).toBeVisible()
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: text.sections.cases.title,
            }),
        ).toBeVisible()
        await expect(title).toBeFocused()
        await expect(title).toHaveAttribute('aria-invalid', 'true')
    })

    test('a 409 says the profile was changed elsewhere and offers the newer version', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await openSection(page, 'career')
        const headline = field(page, text.fields.career.headline._)
        await headline.fill('Mine')
        await mockApi.saveElsewhere()
        await save(page)
        const dialog = page.getByRole('dialog', {
            name: text.conflict.title,
        })
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText('Version 4 is saved now; this form started from version 3.')
        expect(await axe(page)).toEqual([])
        // Back to the form: the edit is still there, nothing was overwritten.
        await button(dialog, text.conflict.close).click()
        await expect(headline).toHaveValue('Mine')
        expect((await mockApi.profile()).version).toBe(4)

        await save(page)
        await button(dialog, text.conflict.reload).click()
        await expect(dialog).toBeHidden()
        await expect(headline).toHaveValue('Senior Full-Stack Engineer')
        await expect(saveBar(page)).toContainText('Version 4')
        // From the newer version a save goes through.
        await headline.fill('Mine')
        await save(page)
        await expect(savedToast(page, 5)).toBeVisible()
    })
})

test.describe('profile: versions', () => {
    test('lists the saves, opens one read only and restores it as unsaved changes', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await button(page, text.versions.open).click()
        const sheet = page.getByRole('dialog', {
            name: text.versions.title,
        })
        await expect(sheet.getByRole('listitem')).toHaveCount(3)
        await expect(sheet.getByRole('listitem').first()).toContainText(text.versions.current)
        expect(await axe(page)).toEqual([])
        await button(sheet, /^Version 1/).click()
        await expect(sheet).toBeHidden()

        await expect(page.getByText(/^Version 1 of .*read only$/)).toBeVisible()
        await expect(saveBar(page)).toBeHidden()
        await openSection(page, 'career')
        const headline = field(page, text.fields.career.headline._)
        await expect(headline).toHaveValue('Full-Stack Engineer')
        await expect(headline).toBeDisabled()
        expect(await axe(page)).toEqual([])

        await button(page, text.versions.restore).click()
        await expect(headline).toBeEnabled()
        await expect(headline).toHaveValue('Full-Stack Engineer')
        await expect(saveBar(page)).toContainText('Unsaved changes: Career')
        await save(page)
        await expect(savedToast(page, 4)).toBeVisible()
        expect((await mockApi.profile()).document.career.headline).toBe('Full-Stack Engineer')
    })

    test('going back from a version leaves the form as it was', async ({ page }) => {
        await page.goto('/profile?lang=en')
        const firstName = field(page, text.fields.person.names.firstName._)
        await firstName.fill('Edited')
        await button(page, text.versions.open).click()
        await button(page, /^Version 2/).click()
        await expect(firstName).toHaveValue('Alex')
        await button(page, text.versions.back).click()
        await expect(firstName).toHaveValue('Edited')
    })
})

test.describe('profile: import and export', () => {
    test('pasted JSON shows what changes by section and loads as unsaved changes', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await button(page, text.import.open).click()
        const dialog = page.getByRole('dialog', {
            name: text.import.title,
        })
        const paste = dialog.getByRole('textbox', {
            name: text.import.paste,
        })
        await paste.fill('{ not json')
        await button(dialog, text.import.check).click()
        await expect(dialog.getByRole('alert')).toContainText('This is not valid JSON')

        await paste.fill(
            JSON.stringify({
                career: {
                    headline: 'Imported headline',
                },
                // The same as the form holds, written without the defaults.
                languages: [
                    {
                        code: 'en',
                        name: 'English',
                        level: 'c1',
                        note: 'C1, full professional proficiency',
                    },
                ],
                notASection: true,
            }),
        )
        await button(dialog, text.import.check).click()
        const rows = dialog.getByRole('listitem')
        await expect(
            rows.filter({
                hasText: text.sections.career.title,
            }),
        ).toContainText(text.import.changed)
        await expect(
            rows.filter({
                hasText: text.sections.languages.title,
            }),
        ).toContainText(text.import.same)
        await expect(
            rows.filter({
                hasText: text.sections.cases.title,
            }),
        ).toContainText(text.import.absent)
        await expect(dialog).toContainText('notASection')
        expect(await axe(page)).toEqual([])

        await button(dialog, text.import.apply).click()
        await expect(dialog).toBeHidden()
        await expect(saveBar(page)).toContainText('Unsaved changes: Career')
        await openSection(page, 'career')
        // The import replaced the section: what the file left out is now empty.
        await expect(field(page, text.fields.career.headline._)).toHaveValue('Imported headline')
        await expect(field(page, text.fields.career.stackLine._)).toHaveValue('')
        // Nothing reached the backend yet.
        expect((await mockApi.profile()).version).toBe(3)
    })

    test('a file the backend would refuse is announced, loaded anyway and refused on save', async ({
        page,
    }, testInfo) => {
        await page.goto('/profile?lang=en')
        await button(page, text.import.open).click()
        const dialog = page.getByRole('dialog', {
            name: text.import.title,
        })
        const file = testInfo.outputPath('profile.json')
        writeFileSync(
            file,
            JSON.stringify({
                person: {
                    email: 'broken',
                },
            }),
        )
        await dialog.getByLabel(text.import.fileLabel).setInputFiles(file)
        await expect(dialog).toContainText('File: profile.json')
        await expect(dialog).toContainText('will refuse this file as it is: 1 problem')
        await button(dialog, text.import.apply).click()
        await save(page)
        await expect(field(page, text.fields.person.email._)).toHaveAttribute('aria-invalid', 'true')
    })

    test('Export saves the document of the form as a file that Import takes back', async ({ page }) => {
        await page.goto('/profile?lang=en')
        const download = page.waitForEvent('download')
        await button(page, text.export.button).click()
        const exported = await download
        expect(exported.suggestedFilename()).toBe('tailor-profile-v3.json')
        const document = JSON.parse(readFileSync(await exported.path(), 'utf8'))
        expect(document).toEqual((await mockApi.profile()).document)

        await button(page, text.import.open).click()
        const dialog = page.getByRole('dialog', {
            name: text.import.title,
        })
        await dialog.getByLabel(text.import.fileLabel).setInputFiles(await exported.path())
        await expect(dialog).toContainText(text.import.nothing)
    })
})

test.describe('profile: the master CV', () => {
    test('downloads the PDF under the name the backend gives it', async ({ page }) => {
        await page.goto('/profile?lang=en')
        const download = page.waitForEvent('download')
        await button(page, text.masterCv.button).click()
        expect((await download).suggestedFilename()).toBe('Alex-Example-Senior-Full-Stack-Engineer-CV.pdf')
    })

    test('says so when the PDF tool is busy', async ({ page }) => {
        await mockApi.pdf('busy')
        await page.goto('/profile?lang=en')
        await button(page, text.masterCv.button).click()
        await expect(page.getByText(text.masterCv.busy)).toBeVisible()
        const response = await page.request.get('/api/profile/cv.pdf')
        expect(response.status()).toBe(503)
        expect(response.headers()['retry-after']).toBe('5')
    })
})

test.describe('profile: a profile that makes no CV', () => {
    test('the 422 of the master CV says so and nothing is downloaded', async ({ page }) => {
        await mockApi.pdf('unprocessable')
        await page.goto('/profile?lang=en')
        let downloads = 0
        page.on('download', () => {
            downloads += 1
        })
        await button(page, text.masterCv.button).click()
        await expect(page.getByText(text.masterCv.unprocessable)).toBeVisible()
        expect(downloads).toBe(0)
        const response = await page.request.get('/api/profile/cv.pdf')
        expect(response.status()).toBe(422)
        expect(await response.json()).toMatchObject({
            code: 'UNPROCESSABLE',
        })
    })
})

test.describe('profile: before the first save', () => {
    test('a blank form to fill, Import at hand, no master CV; the first save is version 1', async ({ page }) => {
        await mockApi.clearProfile()
        await page.goto('/profile?lang=en')
        await expect(page.getByText(text.empty.title)).toBeVisible()
        await expect(saveBar(page)).toContainText(text.save.notSavedYet)
        await expect(button(page, text.masterCv.button)).toBeDisabled()
        await expect(
            page
                .getByRole('region', {
                    name: text.empty.title,
                })
                .getByRole('button', {
                    name: text.import.open,
                }),
        ).toBeVisible()
        expect(await axe(page)).toEqual([])

        await button(page, text.fields.person.names._add).click()
        await field(page, text.fields.person.names.firstName._).fill('Sam')
        await save(page)
        await expect(savedToast(page, 1)).toBeVisible()
        await expect(page.getByText(text.empty.title)).toBeHidden()
        await expect(button(page, text.masterCv.button)).toBeEnabled()
        const saved = await mockApi.profile()
        expect(saved.document.person.names[0]?.firstName).toBe('Sam')
        // Defaults came back from the backend.
        expect(saved.document.settings.maxPages).toBe(2)
    })
})

test.describe('profile: accessibility', () => {
    for (const [lang, catalog] of [
        [
            'en',
            en,
        ],
        [
            'ru',
            ru,
        ],
    ] as const) {
        test(`every section has no axe violations (${lang})`, async ({ page }) => {
            test.slow()
            await page.goto(`/profile?lang=${lang}`)
            for (const section of SECTIONS) {
                await openSection(page, section, catalog)
                await expect(
                    page.getByRole('heading', {
                        level: 2,
                        name: catalog.profile.sections[section].title,
                    }),
                ).toBeVisible()
                // The first card of the section, open: its fields are scanned too.
                const closed = page.locator('[data-slot="item-card"] > div > button[aria-expanded="false"]').first()
                if (await closed.isVisible()) await closed.click()
                expect(await axe(page), section).toEqual([])
            }
        })
    }

    test('on a phone the sections are a select and the form still works', async ({ page }) => {
        await page.setViewportSize({
            width: 390,
            height: 844,
        })
        await page.goto('/profile?lang=en')
        await page
            .getByRole('combobox', {
                name: text.nav.choose,
            })
            .selectOption('career')
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: text.sections.career.title,
            }),
        ).toBeVisible()
        expect(await axe(page)).toEqual([])
        // Nothing is wider than the screen.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    })

    test('labels are bound to their controls and the form is usable from the keyboard', async ({ page }) => {
        await page.goto('/profile?lang=en')
        await page
            .getByLabel(text.fields.person.email._, {
                exact: true,
            })
            .focus()
        await page.keyboard.press('Tab')
        await expect(field(page, text.fields.person.telegram._)).toBeFocused()
    })
})
