import AxeBuilder from '@axe-core/playwright'
import { type Page } from '@playwright/test'
import { animationsDone, en, expect, mockApi, ru, test } from './fixtures'

const WCAG = [
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
]

async function expectNoViolations(page: Page) {
    await animationsDone(page)
    const results = await new AxeBuilder({
        page,
    })
        .withTags(WCAG)
        .analyze()
    expect(results.violations).toEqual([])
}

test.describe('accessibility', () => {
    for (const path of [
        '/profile',
        '/nowhere',
    ]) {
        test(`${path} has no axe violations`, async ({ page }) => {
            await page.goto(path)
            await page.locator('main').waitFor()
            await expectNoViolations(page)
        })
    }

    // The vacancy screens in both languages, wide and at 390 px.
    for (const [lang, messages] of [
        [
            'en',
            en,
        ],
        [
            'ru',
            ru,
        ],
    ] as const) {
        for (const width of [
            1280,
            390,
        ]) {
            test.describe(`${lang}, ${width} px`, () => {
                test.use({
                    viewport: {
                        width,
                        height: 900,
                    },
                })

                test('the base, with filters open on a phone', async ({ page }) => {
                    await page.goto(`/vacancies?lang=${lang}&role=frontend`)
                    await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible()
                    if (width < 1024)
                        await page
                            .getByText(messages.vacancies.filters.label)
                            .filter({
                                visible: true,
                            })
                            .first()
                            .click()
                    await expectNoViolations(page)
                })

                test('adding, with a run waiting for a text and the dialog open', async ({ page }) => {
                    await page.goto(`/vacancies/add?lang=${lang}`)
                    await page
                        .getByLabel(messages.vacancies.add.links.label)
                        .fill(
                            'https://jobs.example.com/needs-text/a\nhttps://jobs.example.com/quietloop/ai-product-engineer',
                        )
                    await page
                        .getByRole('button', {
                            name: messages.vacancies.add.submit,
                            exact: true,
                        })
                        .click()
                    const attach = page.getByRole('button', {
                        name: messages.vacancies.progress.attachFor.replace(
                            '{source}',
                            'jobs.example.com/needs-text/a',
                        ),
                    })
                    await expect(
                        page.getByText(messages.vacancies.stages.duplicate, {
                            exact: true,
                        }),
                    ).toBeVisible()
                    await expect(attach).toBeVisible()
                    await expectNoViolations(page)
                    await attach.click()
                    await expect(page.getByRole('dialog')).toBeVisible()
                    await expectNoViolations(page)
                })

                test('the applications, with rows chosen', async ({ page }) => {
                    await page.goto(`/pool?lang=${lang}`)
                    await expect(page.getByRole('main').getByRole('checkbox').first()).toBeVisible()
                    await page.getByRole('main').getByRole('checkbox').nth(1).check()
                    if (width < 1024)
                        await page
                            .getByText(messages.pool.filters.label)
                            .filter({
                                visible: true,
                            })
                            .first()
                            .click()
                    await expectNoViolations(page)
                })

                test('the applications after a rebuild of the rows chosen', async ({ page }) => {
                    await page.goto(`/pool?lang=${lang}&stale=yes`)
                    await page.getByRole('main').getByRole('checkbox').first().check()
                    await page
                        .getByRole('button', {
                            // The plural's "=0" form is the bare verb every form starts with.
                            name: new RegExp(`^${/=0 \{([^}]*)\}/.exec(messages.pool.rebuild.bulk)?.[1]}`),
                        })
                        .click()
                    const result = page.getByRole('region', {
                        name: messages.pool.rebuild.resultLabel,
                    })
                    await expect(result).toBeVisible()
                    // The click scrolled the sticky header over a row; the scan is of the page as it opens.
                    await result.scrollIntoViewIfNeeded()
                    await page.evaluate(() => window.scrollTo(0, 0))
                    await expectNoViolations(page)
                })

                test('an application with its match', async ({ page }) => {
                    await page.goto(`/pool?lang=${lang}&group=D`)
                    await page
                        .getByRole('list', {
                            name: messages.pool.listLabel,
                        })
                        .getByRole('link')
                        .first()
                        .click()
                    await expect(
                        page.getByRole('heading', {
                            name: messages.pool.match.title,
                        }),
                    ).toBeVisible()
                    await expectNoViolations(page)
                })

                test('an application with its CVs, two compared', async ({ page }) => {
                    await page.goto(`/pool?lang=${lang}&group=A&hasCv=yes`)
                    await page
                        .getByRole('list', {
                            name: messages.pool.listLabel,
                        })
                        .getByRole('link')
                        .first()
                        .click()
                    await page.getByText(messages.pool.cv.compare.summary).click()
                    await expect(
                        page.getByRole('list', {
                            name: messages.pool.cv.compare.textCaption.replace('{a}', '1').replace('{b}', '2'),
                        }),
                    ).toBeVisible()
                    await expectNoViolations(page)
                    await page
                        .getByRole('button', {
                            name: messages.pool.cv.compare.byPlan,
                        })
                        .click()
                    await expect(
                        page.getByRole('table', {
                            name: messages.pool.cv.compare.caption,
                        }),
                    ).toBeVisible()
                    await expectNoViolations(page)
                })

                test('the pack, its form and its texts', async ({ page }) => {
                    await page.goto(`/pool?lang=${lang}&group=A&hasCv=yes`)
                    await page
                        .getByRole('list', {
                            name: messages.pool.listLabel,
                        })
                        .getByRole('link')
                        .first()
                        .click()
                    await expect(
                        page.getByRole('list', {
                            name: messages.pool.pack.form.listLabel,
                        }),
                    ).toBeVisible()
                    await expectNoViolations(page)
                    await page
                        .getByRole('link', {
                            name: messages.pool.pack.tabs.texts,
                        })
                        .click()
                    await expect(
                        page.getByRole('heading', {
                            name: messages.pool.pack.texts.coverLetter,
                        }),
                    ).toBeVisible()
                    // The tab's link scrolls to the materials: the sticky header then lies over the jump links.
                    await page.evaluate(() => window.scrollTo(0, 0))
                    await expectNoViolations(page)
                })

                test('the base CV, a file read and the preview open', async ({ page }) => {
                    await page.goto(`/profile?lang=${lang}&section=baseCv`)
                    await page.getByLabel(messages.profile.baseCv.upload).setInputFiles({
                        name: 'cv.tex',
                        mimeType: 'application/x-tex',
                        buffer: Buffer.from('\\section{Experience}'),
                    })
                    await expect(
                        page.getByRole('button', {
                            name: messages.profile.baseCv.review.apply,
                        }),
                    ).toBeVisible()
                    await page
                        .getByRole('button', {
                            name: messages.profile.baseCv.preview.show,
                        })
                        .click()
                    await expect(
                        page.getByRole('region', {
                            name: messages.profile.baseCv.preview.label,
                        }),
                    ).toBeVisible()
                    await page.evaluate(() => window.scrollTo(0, 0))
                    await expectNoViolations(page)
                })

                test('one case opened by its address', async ({ page }) => {
                    await page.goto(`/profile?lang=${lang}&section=cases&case=c3`)
                    await expect(page.locator(':focus')).toHaveValue('Cut page load time in half')
                    await expectNoViolations(page)
                })

                test('the day, with a "no answer?" row', async ({ page }) => {
                    await mockApi.quietNorthwind()
                    await page.goto(`/today?lang=${lang}`)
                    await expect(
                        page.getByRole('list', {
                            name: messages.today.followUps.listLabel,
                        }),
                    ).toBeVisible()
                    await expectNoViolations(page)
                })

                for (const [part, ready] of [
                    [
                        'funnel',
                        (page: Page) =>
                            page.getByRole('table', {
                                name: messages.agenda.funnel.table.caption,
                            }),
                    ],
                    [
                        'interviews',
                        (page: Page) =>
                            page.getByRole('heading', {
                                name: messages.agenda.interviews.upcoming,
                            }),
                    ],
                    [
                        'tasks',
                        (page: Page) =>
                            page.getByRole('list', {
                                name: messages.agenda.tasks.listLabel,
                            }),
                    ],
                    [
                        'needs-text',
                        (page: Page) =>
                            page.getByRole('list', {
                                name: messages.agenda.needsText.listLabel,
                            }),
                    ],
                    [
                        'settings',
                        (page: Page) =>
                            page.getByRole('button', {
                                name: messages.agenda.settings.save,
                            }),
                    ],
                ] as const) {
                    test(`the applications' ${part}`, async ({ page }) => {
                        await page.goto(`/pool/${part}?lang=${lang}`)
                        await expect(ready(page)).toBeVisible()
                        await expectNoViolations(page)
                    })
                }

                test('an interview being edited, a task being added', async ({ page }) => {
                    await page.goto(`/pool/interviews?lang=${lang}`)
                    await page
                        .getByRole('button', {
                            name: new RegExp(`^${messages.agenda.interviews.edit}`),
                        })
                        .first()
                        .click()
                    await expect(page.getByRole('dialog')).toBeVisible()
                    await expectNoViolations(page)
                    await page.goto(`/pool/tasks?lang=${lang}`)
                    await page
                        .getByRole('button', {
                            name: messages.agenda.tasks.add,
                        })
                        .click()
                    await expect(page.getByRole('dialog')).toBeVisible()
                    await expectNoViolations(page)
                })

                test('the card, raw text open', async ({ page }) => {
                    const id = await mockApi.vacancyId('Northwind Labs')
                    await page.goto(`/vacancies/${id}?lang=${lang}`)
                    await page.getByText(messages.vacancies.card.raw.show).click()
                    await expect(page.getByText(messages.vacancies.card.raw.hide)).toBeVisible()
                    await expectNoViolations(page)
                })
            })
        }
    }
})
