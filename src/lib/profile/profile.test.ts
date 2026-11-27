import { readFileSync } from 'node:fs'
import { describe, expect, it, test } from 'vitest'
import en from '@/i18n/messages/en.json'
import ru from '@/i18n/messages/ru.json'
import { type ProfileDocument } from '@/lib/api/types'
import { changedSections, deepEqual } from './diff'
import { BLANK_CV_RULES, blankDocument, CASE_CATEGORIES, cvRulesDefaults, SECTIONS, sectionCount } from './document'
import { type FieldSpec, MOVED_FIELDS, OPTIONS, SECTION_FIELDS, specKeys } from './form-spec'
import { parseImport, planImport } from './import'
import { countBySection, itemsOnPath, remapIssues, sectionOf, withoutIssuesAt } from './issues'
import { type Json, resolve, schemaOf, validate, withDefaults } from './json-schema'
import { normalizeImport } from './normalize'
import { getIn, isUnder, remapPath, removal, setIn, swap } from './paths'
import { followCaseId, followEmploymentId, followProjectId } from './refs'

/** The document as the gateway's contract describes it (the mock's copy of its OpenAPI document). */
const contract = schemaOf(
    JSON.parse(readFileSync(new URL('../../../e2e/mock-api/openapi.json', import.meta.url), 'utf8')),
    'ProfileDocument',
)

const sample = (): ProfileDocument =>
    withDefaults(contract, contract, {
        employments: [
            {
                id: 'acme',
                company: {
                    name: 'Acme',
                },
                title: 'Engineer',
                start: '2020-01',
                projects: [
                    {
                        id: 'shop',
                        name: 'Shop',
                    },
                ],
            },
            {
                id: 'beta',
                company: {
                    name: 'Beta',
                },
                title: 'Engineer',
                start: '2018-01',
            },
        ],
        cases: [
            {
                id: 'c1',
                employmentId: 'acme',
                projectId: 'shop',
                title: 'One',
                variants: {
                    full: 'a',
                    compact: 'a',
                    minimal: 'a',
                },
            },
            {
                id: 'c2',
                employmentId: 'beta',
                title: 'Two',
                variants: {
                    full: 'b',
                    compact: 'b',
                    minimal: 'b',
                },
            },
        ],
    }) as ProfileDocument

describe('paths', () => {
    it('reads and writes by dotted path, sharing what it does not touch', () => {
        const document = sample()
        const next = setIn(document, 'cases.1.variants.full', 'changed')
        expect(getIn(next, 'cases.1.variants.full')).toBe('changed')
        expect(getIn(document, 'cases.1.variants.full')).toBe('b')
        expect(next.cases[0]).toBe(document.cases[0])
        expect(next.employments).toBe(document.employments)
        expect(Array.isArray(next.cases)).toBe(true)
    })

    it('removes an optional key that is cleared', () => {
        const withEmail = setIn(blankDocument(), 'person.email', 'a@example.com')
        expect('email' in setIn(withEmail, 'person.email', undefined).person).toBe(false)
    })

    it('knows what is under what', () => {
        expect(isUnder('cases.10', 'cases.1')).toBe(false)
        expect(isUnder('cases.1.title', 'cases.1')).toBe(true)
        expect(isUnder('cases', '')).toBe(true)
    })

    it('follows items of a list that moved or went', () => {
        expect(remapPath('cases.2.title', 'cases', removal(1))).toBe('cases.1.title')
        expect(remapPath('cases.1.title', 'cases', removal(1))).toBeNull()
        expect(remapPath('cases.0', 'cases', swap(0, 3))).toBe('cases.3')
        expect(remapPath('employments.0.projects.2.id', 'employments.0.projects', removal(0))).toBe(
            'employments.0.projects.1.id',
        )
        // Another list, and the list itself, stay.
        expect(remapPath('employments.1.projects.2.id', 'employments.0.projects', removal(0))).toBe(
            'employments.1.projects.2.id',
        )
        expect(remapPath('cases', 'cases', removal(0))).toBe('cases')
    })
})

describe('issues', () => {
    const issues = [
        {
            path: 'person.email',
            message: 'Invalid email address',
        },
        {
            path: 'cases.1.title',
            message: 'Too small',
        },
        {
            path: 'cases.3.keyClaims.0.text',
            message: 'Too small',
        },
        {
            path: '',
            message: 'Unrecognized key: "extra"',
        },
    ]

    it('counts them by section; the document itself belongs to none', () => {
        expect(countBySection(issues)).toEqual({
            person: 1,
            cases: 2,
        })
        expect(sectionOf('')).toBeNull()
        expect(sectionOf('nope.x')).toBeNull()
    })

    it('drops those of an edited field and keeps the same array when nothing matched', () => {
        expect(withoutIssuesAt(issues, 'cases.1').map(issue => issue.path)).toEqual([
            'person.email',
            'cases.3.keyClaims.0.text',
            '',
        ])
        expect(withoutIssuesAt(issues, 'career.headline')).toBe(issues)
    })

    it('moves with the items of a list', () => {
        expect(remapIssues(issues, 'cases', removal(1)).map(issue => issue.path)).toEqual([
            'person.email',
            'cases.2.keyClaims.0.text',
            '',
        ])
    })

    it('names the items to open on the way to a field', () => {
        expect(itemsOnPath('cases.3.keyClaims.0.text')).toEqual([
            'cases.3',
            'cases.3.keyClaims.0',
        ])
        expect(itemsOnPath('person.email')).toEqual([])
    })
})

describe('diff', () => {
    it('compares JSON and names the sections that differ', () => {
        const a = sample()
        const b = setIn(setIn(a, 'career.headline', 'New'), 'cases.0.title', 'Changed')
        expect(deepEqual(a, sample())).toBe(true)
        expect(
            deepEqual(
                {
                    a: 1,
                },
                {
                    a: 1,
                    b: undefined,
                },
            ),
        ).toBe(false)
        expect(deepEqual([], {})).toBe(false)
        expect(changedSections(a, b)).toEqual([
            'career',
            'cases',
        ])
    })
})

describe('references', () => {
    it('cases follow a renamed employment', () => {
        const next = followEmploymentId(sample(), 0, 'acme-inc')
        expect(next.cases.map(item => item.employmentId)).toEqual([
            'acme-inc',
            'beta',
        ])
    })

    it('but never into another employment, and not from an ambiguous id', () => {
        const document = sample()
        expect(followEmploymentId(document, 0, 'beta')).toBe(document)
        const twins = setIn(document, 'employments.1.id', 'acme')
        expect(followEmploymentId(twins, 0, 'other')).toBe(twins)
    })

    it('the base CV follows a renamed employment and a renamed case', () => {
        const document = setIn(sample(), 'baseCv.employments', [
            {
                employmentId: 'acme',
                caseIds: [
                    sample().cases[0]?.id,
                ],
            },
        ])
        expect(followEmploymentId(document, 0, 'acme-inc').baseCv.employments[0]?.employmentId).toBe('acme-inc')
        expect(followCaseId(document, 0, 'renamed').baseCv.employments[0]?.caseIds).toEqual([
            'renamed',
        ])
    })

    it('cases follow a renamed project of their employment', () => {
        expect(followProjectId(sample(), 0, 0, 'store').cases[0]?.projectId).toBe('store')
    })
})

describe('import', () => {
    it('takes the document itself or what GET /profile answers', () => {
        const bare = parseImport('{"career":{"headline":"A"}}')
        const wrapped = parseImport('{"version":3,"document":{"career":{"headline":"A"}}}')
        expect(bare).toEqual(wrapped)
        expect(bare).toMatchObject({
            ok: true,
        })
    })

    it('drops what older exports had: aiOnly', () => {
        const parsed = parseImport(
            JSON.stringify({
                employments: [
                    {
                        id: 'a',
                        aiOnly: true,
                        quota: {
                            general: {
                                min: 2,
                                target: 4,
                            },
                            ai: {
                                min: 1,
                                target: 2,
                            },
                        },
                    },
                ],
                skills: [
                    {
                        label: 'AI',
                        aiOnly: true,
                        items: [],
                    },
                ],
                summary: [
                    {
                        id: 'profile',
                        aiOnly: false,
                    },
                ],
            }),
        )
        expect(parsed).toEqual({
            ok: true,
            value: {
                employments: [
                    {
                        id: 'a',
                        quota: {
                            general: {
                                min: 2,
                                target: 4,
                            },
                            ai: {
                                min: 1,
                                target: 2,
                            },
                        },
                    },
                ],
                skills: [
                    {
                        label: 'AI',
                        items: [],
                    },
                ],
                summary: [
                    {
                        id: 'profile',
                    },
                ],
            },
        })
    })

    test.for([
        [
            '',
            'empty',
        ],
        [
            '{ nope',
            'notJson',
        ],
        [
            '[1]',
            'notObject',
        ],
        [
            '{"x":1}',
            'noSections',
        ],
    ] as const)('refuses %j as %s', ([text, error]) => {
        expect(parseImport(text)).toMatchObject({
            ok: false,
            error,
        })
    })

    it('replaces the sections of the file, keeps the rest and lists what is not a section', () => {
        const current = sample()
        const plan = planImport(current, {
            career: {
                ...current.career,
                headline: 'Imported',
            },
            cases: current.cases,
            extra: 1,
        })
        expect(plan.sections).toMatchObject({
            career: 'changed',
            cases: 'same',
            person: 'absent',
        })
        expect(plan.changed).toBe(1)
        expect(plan.unknownKeys).toEqual([
            'extra',
        ])
        expect(plan.document.career.headline).toBe('Imported')
        expect(plan.document.employments).toBe(current.employments)
    })

    it('fills in defaults before comparing, and reports what the backend would refuse', () => {
        const current = sample()
        const { value, issues } = normalizeImport(
            {
                career: {},
                person: {
                    email: 'broken',
                },
            },
            contract,
        )
        expect(planImport(current, value).sections.career).toBe('same')
        // A refused section is kept as written, for the form to show.
        expect(value.person).toEqual({
            email: 'broken',
        })
        expect(issues).toEqual([
            {
                path: 'person.email',
                message: 'Invalid email address',
            },
        ])
    })

    it('without the backend’s schema, takes the file as written and leaves the verdict to the save', () => {
        expect(
            normalizeImport(
                {
                    career: {},
                },
                null,
            ),
        ).toEqual({
            value: {
                career: {},
            },
            issues: [],
        })
    })
})

describe('the blank document', () => {
    it('is what the schema makes of {}, with the CV rules read from its JSON Schema', () => {
        const defaults = cvRulesDefaults(contract)
        expect(defaults.prompt).not.toBe('')
        expect(blankDocument(defaults)).toEqual(withDefaults(contract, contract, {}))
        expect(validate(contract, contract, blankDocument(defaults))).toEqual([])
    })

    it('keeps blank CV rules when the schema cannot be read', () => {
        expect(cvRulesDefaults(null)).toEqual(BLANK_CV_RULES)
        expect(blankDocument().cvRules).toEqual(BLANK_CV_RULES)
    })

    it('has the sections and categories of the schema, in its order', () => {
        expect(SECTIONS).toEqual(Object.keys(resolve(contract, contract).properties as Json))
        const profileCase = resolve(contract, (resolve(contract, (contract.$defs as Json).ProfileCases) as Json).items)
        expect(CASE_CATEGORIES).toEqual(
            Object.keys(resolve(contract, (profileCase.properties as Json).categoryRatings).properties as Json),
        )
    })

    it('counts what a section holds', () => {
        const document = sample()
        expect(sectionCount(document, 'cases')).toBe(2)
        expect(sectionCount(document, 'career')).toBeNull()
        expect(sectionCount(document, 'story')).toBe(0)
    })
})

/** A node of the contract with `$ref` followed. */
const resolved = (schema: unknown): Json => resolve(contract, schema)
const jsonSchema = contract

/** Every key of the document a person can set, from the schema: lists and objects opened, down to the leaves. */
function schemaLeaves(schema: Json, base: string, into: string[]) {
    const node = resolved(schema)
    if (node.type === 'object' && node.properties) {
        for (const [key, child] of Object.entries(node.properties))
            schemaLeaves(child as Json, base === '' ? key : `${base}.${key}`, into)
        return
    }
    if (node.type === 'array' && node.items && resolved(node.items as Json).type === 'object') {
        schemaLeaves(node.items as Json, base, into)
        return
    }
    into.push(base)
}

/** The same from the form spec. */
function specLeaves(fields: FieldSpec[], base: string, into: string[]) {
    for (const field of fields) {
        const key = field.key === '' ? base : `${base}.${field.key}`
        if (field.kind === 'group' || field.kind === 'list') specLeaves(field.fields, key, into)
        else if (field.kind === 'ratings') for (const category of field.categories) into.push(`${key}.${category}`)
        else into.push(key)
    }
}

describe('the form spec', () => {
    it('has a control for every field of the schema, and for nothing else', () => {
        const fromSchema: string[] = []
        schemaLeaves(jsonSchema, '', fromSchema)
        const fromSpec: string[] = []
        for (const section of SECTIONS) specLeaves(SECTION_FIELDS[section], section, fromSpec)
        for (const moved of MOVED_FIELDS) specLeaves(moved.fields, moved.base, fromSpec)
        expect(fromSpec.sort()).toEqual(fromSchema.sort())
    })

    it('offers exactly the options the schema allows', () => {
        const enumAt = (path: string[]) => {
            let node = resolved(jsonSchema)
            for (const key of path)
                node = resolved(key === '[]' ? node.items : (node.properties as Json | undefined)?.[key])
            return node.enum
        }
        expect(
            enumAt([
                'person',
                'links',
                '[]',
                'kind',
            ]),
        ).toEqual(OPTIONS.linkKind)
        expect(
            enumAt([
                'person',
                'names',
                '[]',
                'locale',
            ]),
        ).toEqual(OPTIONS.locale)
        expect(
            enumAt([
                'career',
                'targetRoles',
                '[]',
                'role',
            ]),
        ).toEqual(OPTIONS.targetRole)
        expect(
            enumAt([
                'career',
                'seniority',
            ]),
        ).toEqual(OPTIONS.seniority)
        expect(
            enumAt([
                'employments',
                '[]',
                'kind',
            ]),
        ).toEqual(OPTIONS.employmentKind)
        expect(
            enumAt([
                'employments',
                '[]',
                'format',
            ]),
        ).toEqual(OPTIONS.workFormat)
        expect(
            enumAt([
                'languages',
                '[]',
                'level',
            ]),
        ).toEqual(OPTIONS.languageLevel)
        expect(
            enumAt([
                'applicationFacts',
                'salary',
                '[]',
                'period',
            ]),
        ).toEqual(OPTIONS.salaryPeriod)
        expect(
            enumAt([
                'applicationFacts',
                'salary',
                '[]',
                'basis',
            ]),
        ).toEqual(OPTIONS.salaryBasis)
        expect(
            enumAt([
                'voice',
                'templates',
                '[]',
                'channel',
            ]),
        ).toEqual(OPTIONS.voiceChannel)
        expect(
            enumAt([
                'settings',
                'factsMode',
            ]),
        ).toEqual(OPTIONS.factsMode)
    })

    it('makes blank items the schema accepts once their required texts are filled', () => {
        const fill = (value: unknown): unknown => {
            if (value === '') return 'x1'
            if (Array.isArray(value)) return value.map(fill)
            if (typeof value === 'object' && value !== null)
                return Object.fromEntries(
                    Object.entries(value).map(([key, child]) => [
                        key,
                        fill(child),
                    ]),
                )
            return value
        }
        const blanks = (
            fields: FieldSpec[],
            path: string[],
        ): [
            string[],
            Record<string, unknown>,
        ][] =>
            fields.flatMap(field => {
                const here =
                    field.key === ''
                        ? path
                        : [
                              ...path,
                              field.key,
                          ]
                if (field.kind === 'list')
                    return [
                        [
                            here,
                            field.blank(),
                        ] as [
                            string[],
                            Record<string, unknown>,
                        ],
                        ...blanks(field.fields, [
                            ...here,
                            '[]',
                        ]),
                    ]
                return field.kind === 'group' ? blanks(field.fields, here) : []
            })
        for (const section of SECTIONS) {
            for (const [path, blank] of blanks(SECTION_FIELDS[section], [
                section,
            ])) {
                let node = resolved(contract)
                for (const key of path)
                    node = resolved(key === '[]' ? node.items : (node.properties as Json | undefined)?.[key])
                const item = node.items
                const filled = fill(blank) as Record<string, unknown>
                // Formats a placeholder cannot satisfy.
                for (const [key, value] of Object.entries({
                    start: '2020-01',
                    url: 'https://example.com',
                    code: 'en',
                    country: 'US',
                    currency: 'USD',
                    questionClass: 'motivation.company',
                }))
                    if (key in filled && filled[key] === 'x1') filled[key] = value
                expect(validate(contract, item, withDefaults(contract, item, filled)), path.join('.')).toEqual([])
            }
        }
    })
})

describe('the catalogs', () => {
    const read = (catalog: unknown, key: string) => getIn(catalog, `profile.fields.${key}`)

    test.for([
        [
            'en',
            en,
        ],
        [
            'ru',
            ru,
        ],
    ] as const)('%s names every field of the form, and every list has its "add"', ([, catalog]) => {
        const missing: string[] = []
        for (const [key, kind] of specKeys()) {
            if (typeof read(catalog, `${key}._`) !== 'string') missing.push(`${key}._`)
            if ((kind === 'list' || kind === 'lines') && typeof read(catalog, `${key}._add`) !== 'string')
                missing.push(`${key}._add`)
        }
        expect(missing).toEqual([])
    })

    test.for([
        [
            'en',
            en,
        ],
        [
            'ru',
            ru,
        ],
    ] as const)('%s names every option and every section', ([, catalog]) => {
        for (const [set, options] of Object.entries(OPTIONS))
            for (const option of options)
                expect(getIn(catalog, `profile.options.${set}.${option}`), `${set}.${option}`).toBeTypeOf('string')
        for (const section of SECTIONS) {
            expect(getIn(catalog, `profile.sections.${section}.title`), section).toBeTypeOf('string')
            expect(getIn(catalog, `profile.sections.${section}.lead`), section).toBeTypeOf('string')
        }
    })

    it('has no text for a field the form does not have', () => {
        const known = new Set(specKeys().map(([key]) => key))
        const extra: string[] = []
        const walk = (node: unknown, key: string) => {
            if (typeof node !== 'object' || node === null) return
            if ('_' in node && !known.has(key)) extra.push(key)
            for (const [name, child] of Object.entries(node))
                if (!name.startsWith('_')) walk(child, key ? `${key}.${name}` : name)
        }
        walk(en.profile.fields, '')
        expect(extra).toEqual([])
    })
})

describe('issues of a save', () => {
    it('lose the `document.` the backend puts before a path of the body', async () => {
        const { documentIssues } = await import('./issues')
        expect(
            documentIssues([
                {
                    path: 'document.cases.0.title',
                    message: 'a',
                },
                {
                    path: 'document',
                    message: 'b',
                },
                {
                    path: 'baseVersion',
                    message: 'c',
                },
            ]).map(issue => issue.path),
        ).toEqual([
            'cases.0.title',
            '',
            'baseVersion',
        ])
    })
})

describe('the words of an issue', () => {
    test.for([
        [
            'Invalid email address',
            'email',
            {},
        ],
        [
            'Too small: expected string to have >=1 characters',
            'empty',
            {},
        ],
        [
            'Too big: expected string to have <=200 characters',
            'maxLength',
            {
                count: 200,
            },
        ],
        [
            'Too small: expected number to be >=1950',
            'minNumber',
            {
                value: 1950,
            },
        ],
        [
            'Invalid input: expected number, received string',
            'type',
            {},
        ],
        [
            'Invalid input: expected string, received undefined',
            'required',
            {},
        ],
        [
            'Invalid option: expected one of "a"|"b"',
            'option',
            {},
        ],
        [
            'a month as YYYY-MM',
            'month',
            {},
        ],
        [
            'duplicate id "c1"',
            'duplicateId',
            {
                id: 'c1',
            },
        ],
        [
            'no project "p" in employment "acme"',
            'noProject',
            {
                id: 'p',
                employment: 'acme',
            },
        ],
        [
            'Unrecognized key: "zzz"',
            'unknownKey',
            {
                keys: '"zzz"',
            },
        ],
    ] as const)('%s is %s', async ([message, kind, values]) => {
        const { issueText } = await import('./issue-text')
        expect(issueText(message)).toEqual({
            kind,
            values,
        })
    })

    test.for([
        [
            'Too small: expected array to have >=2 items',
            'too_small',
            'minItems',
            {
                count: 2,
            },
        ],
        [
            'no employment "acme"',
            'unknown_employment',
            'noEmployment',
            {
                id: 'acme',
            },
        ],
        [
            'A reworded sentence',
            'invalid_format',
            'pattern',
            {},
        ],
        [
            'Expected something else',
            'invalid_type',
            'type',
            {},
        ],
    ] as const)('%s with code %s is %s', async ([message, code, kind, values]) => {
        const { issueText } = await import('./issue-text')
        expect(issueText(message, code)).toEqual({
            kind,
            values,
        })
    })

    it('reads a sentence only as a kind of its code', async () => {
        const { issueText } = await import('./issue-text')
        // The sentence looks like an email problem, the code says it is a missing value.
        expect(issueText('Invalid email address', 'invalid_type')).toEqual({
            kind: 'type',
            values: {},
        })
        expect(issueText('duplicate id "c1"', 'too_big')).toBeNull()
        expect(issueText('Something new', 'custom')).toBeNull()
    })

    it('leaves a sentence it does not know to the backend', async () => {
        const { issueText } = await import('./issue-text')
        expect(issueText('Something new')).toBeNull()
    })

    it('names in both catalogs every kind it can recognize, and every case category', () => {
        for (const catalog of [
            en,
            ru,
        ]) {
            for (const kind of [
                'empty',
                'required',
                'type',
                'integer',
                'email',
                'url',
                'date',
                'option',
                'minLength',
                'maxLength',
                'minNumber',
                'maxNumber',
                'minItems',
                'maxItems',
                'unknownKey',
                'duplicateId',
                'noEmployment',
                'noProject',
                'slug',
                'month',
                'e164',
                'telegram',
                'languageCode',
                'countryCode',
                'currencyCode',
                'questionClass',
                'pattern',
            ])
                expect(getIn(catalog, `profile.issues.${kind}`), kind).toBeTypeOf('string')
            for (const category of CASE_CATEGORIES)
                expect(getIn(catalog, `profile.categories.${category}`), category).toBeTypeOf('string')
        }
    })
})
