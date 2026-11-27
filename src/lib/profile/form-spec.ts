import { CASE_CATEGORIES, type Section } from './document'

/**
 * The form of the profile, field by field: which control edits which key of the
 * document. Section forms are rendered from it, and the labels come from the
 * catalogs under `profile.fields.<section>.<key>...` (list indexes left out). A unit
 * test compares it with the schema, so a field the backend adds cannot go unnoticed.
 */

/** Columns out of six a control takes on a wide screen. */
type Width = 1 | 2 | 3 | 4 | 6

type Base = {
    key: string
    width?: Width
}

export type OptionSet =
    | 'locale'
    | 'linkKind'
    | 'targetRole'
    | 'seniority'
    | 'employmentKind'
    | 'workFormat'
    | 'languageLevel'
    | 'salaryPeriod'
    | 'salaryBasis'
    | 'voiceChannel'
    | 'factsMode'

export type FieldSpec =
    | (Base & {
          kind: 'text'
          /** Cleared: the key leaves the document (the schema's `.optional()`). */
          optional?: boolean
          input?: 'email' | 'url' | 'tel'
          /** Ids, codes and other values typed exactly. */
          code?: boolean
          maxLength?: number
          placeholder?: string
      })
    | (Base & {
          kind: 'area'
          rows?: number
          maxLength?: number
      })
    | (Base & {
          kind: 'number'
          min: number
          max: number
          optional?: boolean
      })
    | (Base & {
          kind: 'month'
          /** What an empty value is: the key removed, or null ("until now"). Neither: required. */
          empty?: 'unset' | 'null'
      })
    | (Base & {
          kind: 'date'
      })
    | (Base & {
          kind: 'select'
          options: readonly string[]
          optionSet: OptionSet
          optional?: boolean
      })
    | (Base & {
          kind: 'switch'
      })
    | (Base & {
          /** An optional yes/no: not set, yes, no. */
          kind: 'tristate'
      })
    | (Base & {
          /** A list of short strings. */
          kind: 'tags'
          max: number
          maxLength: number
      })
    | (Base & {
          /** A list of sentences or paragraphs, each on its own. */
          kind: 'lines'
          max: number
          maxLength: number
      })
    | (Base & {
          /** A set out of a closed list. */
          kind: 'checks'
          options: readonly string[]
          optionSet: OptionSet
      })
    | (Base & {
          kind: 'group'
          fields: FieldSpec[]
          /** An optional object: a switch adds it (as `blank`) and removes it. */
          blank?: () => Record<string, unknown>
          /** A part the backend still holds but no longer reads: kept as it is, never shown. */
          kept?: boolean
      })
    | (Base & {
          kind: 'list'
          fields: FieldSpec[]
          max: number
          blank: () => Record<string, unknown>
          /** `rows`: a few short fields in a line. `cards`: an item that opens, named by `title`. */
          layout: 'rows' | 'cards'
          /** Keys of the item (dotted) shown as the closed card's title and note. */
          title?: string[]
      })
    | (Base & {
          /** The 12 category ratings of a case, 0 to 5. */
          kind: 'ratings'
          categories: readonly string[]
      })
    | (Base & {
          /** A value the schema fixes: shown, not edited. */
          kind: 'fixed'
      })
    | (Base & {
          /** The employment a case belongs to, picked from the document. */
          kind: 'employmentRef'
      })
    | (Base & {
          /** Cases of the employment beside it (`employmentId`), picked from the document, in order. */
          kind: 'caseRefs'
          max: number
      })
    | (Base & {
          /** A project of that employment, or none. */
          kind: 'projectRef'
      })

const SHORT = 200
const LINE = 1_000
const PARAGRAPH = 5_000
const LONG = 20_000

export const OPTIONS = {
    locale: [
        'en',
        'ru',
    ],
    linkKind: [
        'linkedin',
        'github',
        'website',
        'portfolio',
        'telegram',
        'email',
        'other',
    ],
    targetRole: [
        'fullstack',
        'frontend',
        'backend',
        'ai_engineer',
        'platform',
        'devops',
        'mobile',
        'data',
        'qa',
        'engineering_manager',
    ],
    seniority: [
        'junior',
        'middle',
        'senior',
        'staff',
        'principal',
        'lead',
    ],
    employmentKind: [
        'job',
        'side_projects',
    ],
    workFormat: [
        'remote',
        'hybrid',
        'office',
    ],
    languageLevel: [
        'native',
        'c2',
        'c1',
        'b2',
        'b1',
        'a2',
        'a1',
        'none',
    ],
    salaryPeriod: [
        'hour',
        'month',
        'year',
    ],
    salaryBasis: [
        'gross',
        'net',
    ],
    voiceChannel: [
        'telegram',
        'email',
        'linkedin',
    ],
    factsMode: [
        'strict',
        'free',
    ],
} as const satisfies Record<OptionSet, readonly string[]>

const text = (
    key: string,
    more: Partial<
        Extract<
            FieldSpec,
            {
                kind: 'text'
            }
        >
    > = {},
): FieldSpec => ({
    kind: 'text',
    key,
    maxLength: SHORT,
    width: 3,
    ...more,
})
const id = (key = 'id'): FieldSpec =>
    text(key, {
        code: true,
        maxLength: 64,
        width: 2,
    })
const area = (key: string, maxLength: number, rows = 3): FieldSpec => ({
    kind: 'area',
    key,
    maxLength,
    rows,
})
const select = (
    key: string,
    optionSet: OptionSet,
    more: {
        optional?: boolean
        width?: Width
    } = {},
): FieldSpec => ({
    kind: 'select',
    key,
    optionSet,
    options: OPTIONS[optionSet],
    width: 2,
    ...more,
})
const toggle = (key: string, width: Width = 2): FieldSpec => ({
    kind: 'switch',
    key,
    width,
})
const tags = (key: string, max: number, maxLength: number): FieldSpec => ({
    kind: 'tags',
    key,
    max,
    maxLength,
})
const number = (key: string, min: number, max: number, optional = false): FieldSpec => ({
    kind: 'number',
    key,
    min,
    max,
    optional,
    width: 2,
})
const claims = (key: string): FieldSpec => ({
    kind: 'list',
    key,
    max: 20,
    layout: 'rows',
    blank: () => ({
        id: '',
        text: '',
    }),
    fields: [
        id(),
        text('text', {
            maxLength: LINE,
            width: 4,
        }),
    ],
})

export const SECTION_FIELDS: Record<Section, FieldSpec[]> = {
    person: [
        {
            kind: 'list',
            key: 'names',
            max: 5,
            layout: 'rows',
            blank: () => ({
                locale: 'en',
                firstName: '',
                lastName: '',
            }),
            fields: [
                select('locale', 'locale'),
                text('firstName', {
                    width: 2,
                }),
                text('lastName', {
                    width: 2,
                }),
            ],
        },
        text('email', {
            optional: true,
            input: 'email',
            maxLength: 320,
            width: 2,
        }),
        text('telegram', {
            optional: true,
            code: true,
            maxLength: 32,
            width: 2,
        }),
        {
            kind: 'group',
            key: 'phone',
            blank: () => ({
                display: '',
                e164: '',
            }),
            fields: [
                text('display', {
                    input: 'tel',
                    maxLength: 40,
                }),
                text('e164', {
                    input: 'tel',
                    code: true,
                    maxLength: 16,
                }),
            ],
        },
        {
            kind: 'group',
            key: 'location',
            fields: [
                text('city', {
                    width: 2,
                }),
                text('country', {
                    width: 2,
                }),
                text('timezone', {
                    maxLength: 64,
                    width: 2,
                }),
            ],
        },
        {
            kind: 'list',
            key: 'links',
            max: 20,
            layout: 'rows',
            blank: () => ({
                kind: 'website',
                url: '',
                label: '',
            }),
            fields: [
                select('kind', 'linkKind'),
                text('url', {
                    input: 'url',
                    maxLength: 2_000,
                    width: 2,
                }),
                text('label', {
                    width: 2,
                }),
            ],
        },
        tags('citizenship', 5, SHORT),
        tags('residence', 5, SHORT),
        {
            kind: 'list',
            key: 'signatures',
            max: 5,
            layout: 'rows',
            blank: () => ({
                locale: 'en',
                text: '',
            }),
            fields: [
                select('locale', 'locale'),
                text('text', {
                    maxLength: LINE,
                    width: 4,
                }),
            ],
        },
    ],
    career: [
        text('headline', {
            width: 4,
        }),
        select('seniority', 'seniority', {
            optional: true,
        }),
        text('stackLine', {
            maxLength: LINE,
            width: 4,
        }),
        number('careerStartYear', 1950, 2100, true),
        {
            kind: 'list',
            key: 'targetRoles',
            max: OPTIONS.targetRole.length,
            layout: 'rows',
            blank: () => ({
                role: 'fullstack',
                headline: '',
            }),
            fields: [
                select('role', 'targetRole'),
                text('headline', {
                    width: 4,
                }),
            ],
        },
    ],
    employments: [
        {
            kind: 'list',
            key: '',
            max: 50,
            layout: 'cards',
            title: [
                'company.name',
                'title',
            ],
            blank: () => ({
                id: '',
                kind: 'job',
                company: {
                    name: '',
                    domain: '',
                    industry: '',
                    size: '',
                    description: '',
                },
                title: '',
                start: '',
                end: null,
                location: '',
                order: 0,
                fixedBullets: [],
                projects: [],
            }),
            fields: [
                id(),
                text('title', {
                    width: 4,
                }),
                {
                    kind: 'group',
                    key: 'company',
                    fields: [
                        text('name'),
                        text('website', {
                            optional: true,
                            input: 'url',
                            maxLength: 2_000,
                        }),
                        text('domain', {
                            width: 2,
                        }),
                        text('industry', {
                            width: 2,
                        }),
                        text('size', {
                            width: 2,
                        }),
                        text('description', {
                            maxLength: LINE,
                            width: 6,
                        }),
                    ],
                },
                {
                    kind: 'month',
                    key: 'start',
                    width: 2,
                },
                {
                    kind: 'month',
                    key: 'end',
                    empty: 'null',
                    width: 2,
                },
                text('location', {
                    width: 2,
                }),
                select('kind', 'employmentKind'),
                select('format', 'workFormat', {
                    optional: true,
                }),
                number('order', 0, 1_000),
                {
                    kind: 'group',
                    key: 'quota',
                    width: 6,
                    blank: () => ({
                        general: {
                            min: 0,
                            target: 0,
                        },
                        ai: {
                            min: 0,
                            target: 0,
                        },
                    }),
                    fields: [
                        {
                            kind: 'group',
                            key: 'general',
                            width: 6,
                            fields: [
                                number('min', 0, 20),
                                number('target', 0, 20),
                            ],
                        },
                        // The quota for AI vacancies, left from the AI split (D-161): the CV reads `general` only.
                        {
                            kind: 'group',
                            key: 'ai',
                            kept: true,
                            fields: [
                                number('min', 0, 20),
                                number('target', 0, 20),
                            ],
                        },
                    ],
                },
                {
                    kind: 'lines',
                    key: 'fixedBullets',
                    max: 20,
                    maxLength: LINE,
                },
                {
                    kind: 'list',
                    key: 'projects',
                    max: 100,
                    layout: 'rows',
                    blank: () => ({
                        id: '',
                        name: '',
                        description: '',
                    }),
                    fields: [
                        id(),
                        text('name', {
                            width: 4,
                        }),
                        text('description', {
                            maxLength: LINE,
                            width: 6,
                        }),
                    ],
                },
            ],
        },
    ],
    cases: [
        {
            kind: 'list',
            key: '',
            max: 500,
            layout: 'cards',
            title: [
                'title',
                'id',
            ],
            blank: () => ({
                id: '',
                employmentId: '',
                projectId: null,
                title: '',
                primaryTheme: '',
                secondaryThemes: [],
                achievementGroup: '',
                technologies: [],
                capabilities: [],
                keyClaims: [],
                metricClaims: [],
                variants: {
                    full: '',
                    compact: '',
                    minimal: '',
                },
                categoryRatings: Object.fromEntries(
                    CASE_CATEGORIES.map(category => [
                        category,
                        0,
                    ]),
                ),
                whenVacancyMentions: [],
                active: true,
            }),
            fields: [
                id(),
                text('title', {
                    width: 4,
                }),
                {
                    kind: 'employmentRef',
                    key: 'employmentId',
                    width: 3,
                },
                {
                    kind: 'projectRef',
                    key: 'projectId',
                    width: 3,
                },
                toggle('active', 6),
                {
                    kind: 'group',
                    key: 'variants',
                    fields: [
                        area('full', PARAGRAPH),
                        area('compact', PARAGRAPH, 2),
                        area('minimal', PARAGRAPH, 2),
                    ],
                },
                claims('keyClaims'),
                claims('metricClaims'),
                {
                    kind: 'ratings',
                    key: 'categoryRatings',
                    categories: CASE_CATEGORIES,
                },
                tags('technologies', 100, 100),
                text('primaryTheme', {
                    maxLength: 100,
                }),
                text('achievementGroup', {
                    maxLength: 64,
                }),
                tags('secondaryThemes', 20, 100),
                tags('whenVacancyMentions', 50, 100),
                {
                    kind: 'list',
                    key: 'capabilities',
                    max: 50,
                    layout: 'rows',
                    blank: () => ({
                        id: '',
                        name: '',
                    }),
                    fields: [
                        id(),
                        text('name', {
                            width: 4,
                        }),
                    ],
                },
            ],
        },
    ],
    skills: [
        {
            kind: 'list',
            key: '',
            max: 50,
            layout: 'cards',
            title: [
                'label',
            ],
            blank: () => ({
                label: '',
                items: [],
            }),
            fields: [
                text('label', {
                    maxLength: 100,
                    width: 4,
                }),
                {
                    kind: 'list',
                    key: 'items',
                    max: 100,
                    layout: 'rows',
                    blank: () => ({
                        name: '',
                        aliases: [],
                        core: false,
                    }),
                    fields: [
                        text('name', {
                            maxLength: 100,
                            width: 2,
                        }),
                        {
                            ...tags('aliases', 10, 100),
                            width: 3,
                        },
                        {
                            kind: 'switch',
                            key: 'core',
                            width: 1,
                        },
                    ],
                },
            ],
        },
    ],
    education: [
        {
            kind: 'list',
            key: 'degrees',
            max: 20,
            layout: 'cards',
            title: [
                'institution',
                'degree',
            ],
            blank: () => ({
                institution: '',
                degree: '',
                field: '',
            }),
            fields: [
                text('institution', {
                    width: 6,
                }),
                text('degree'),
                text('field'),
                {
                    kind: 'month',
                    key: 'start',
                    empty: 'unset',
                    width: 2,
                },
                {
                    kind: 'month',
                    key: 'end',
                    empty: 'unset',
                    width: 2,
                },
            ],
        },
        {
            kind: 'list',
            key: 'certificates',
            max: 50,
            layout: 'cards',
            title: [
                'name',
                'issuer',
            ],
            blank: () => ({
                name: '',
                issuer: '',
            }),
            fields: [
                text('name', {
                    width: 4,
                }),
                number('year', 1950, 2100, true),
                text('issuer'),
                text('url', {
                    optional: true,
                    input: 'url',
                    maxLength: 2_000,
                }),
            ],
        },
    ],
    languages: [
        {
            kind: 'list',
            key: '',
            max: 30,
            layout: 'rows',
            blank: () => ({
                code: '',
                name: '',
                level: 'b2',
                note: '',
            }),
            fields: [
                text('code', {
                    code: true,
                    maxLength: 3,
                    width: 2,
                }),
                text('name', {
                    maxLength: 100,
                    width: 2,
                }),
                select('level', 'languageLevel'),
                text('note', {
                    width: 6,
                }),
            ],
        },
    ],
    summary: [
        {
            kind: 'list',
            key: '',
            max: 20,
            layout: 'cards',
            title: [
                'id',
                'compact',
            ],
            blank: () => ({
                id: '',
                full: '',
                compact: '',
            }),
            fields: [
                id(),
                area('full', PARAGRAPH, 4),
                area('compact', PARAGRAPH, 3),
            ],
        },
    ],
    story: [
        area('aboutMe', LONG, 8),
        area('motivation', PARAGRAPH, 4),
        {
            kind: 'lines',
            key: 'careerPath',
            max: 50,
            maxLength: PARAGRAPH,
        },
        {
            kind: 'list',
            key: 'personal',
            max: 200,
            layout: 'cards',
            title: [
                'id',
                'text',
            ],
            blank: () => ({
                id: '',
                text: '',
                tags: [],
            }),
            fields: [
                id(),
                {
                    ...tags('tags', 20, 50),
                    width: 4,
                },
                area('text', PARAGRAPH),
            ],
        },
    ],
    applicationFacts: [
        {
            kind: 'group',
            key: 'workAuthorization',
            fields: [
                {
                    kind: 'tristate',
                    key: 'needsSponsorship',
                    width: 3,
                },
                {
                    kind: 'list',
                    key: 'byCountry',
                    max: 100,
                    layout: 'rows',
                    blank: () => ({
                        country: '',
                        authorized: true,
                        needsVisa: false,
                    }),
                    fields: [
                        text('country', {
                            code: true,
                            maxLength: 2,
                            width: 2,
                        }),
                        toggle('authorized'),
                        toggle('needsVisa'),
                    ],
                },
            ],
        },
        {
            kind: 'group',
            key: 'relocation',
            fields: [
                {
                    kind: 'tristate',
                    key: 'willing',
                    width: 3,
                },
                tags('destinations', 50, SHORT),
            ],
        },
        {
            kind: 'checks',
            key: 'workFormats',
            optionSet: 'workFormat',
            options: OPTIONS.workFormat,
        },
        {
            kind: 'list',
            key: 'salary',
            max: 20,
            layout: 'rows',
            blank: () => ({
                amount: 0,
                currency: 'USD',
                period: 'year',
                contract: '',
            }),
            fields: [
                number('amount', 0, 100_000_000),
                text('currency', {
                    code: true,
                    maxLength: 3,
                    width: 2,
                }),
                select('period', 'salaryPeriod'),
                select('basis', 'salaryBasis', {
                    optional: true,
                }),
                text('contract', {
                    maxLength: 100,
                    width: 4,
                }),
            ],
        },
        number('noticePeriodWeeks', 0, 52, true),
        {
            kind: 'date',
            key: 'availableFrom',
            width: 2,
        },
        text('usTaxForm', {
            maxLength: 50,
            width: 2,
        }),
        text('contract', {
            maxLength: LINE,
            width: 6,
        }),
        {
            kind: 'fixed',
            key: 'eeo',
        },
    ],
    answers: [
        {
            kind: 'list',
            key: '',
            max: 500,
            layout: 'cards',
            title: [
                'questionClass',
                'text',
            ],
            blank: () => ({
                id: '',
                questionClass: '',
                locale: 'en',
                text: '',
                short: '',
                tags: [],
            }),
            fields: [
                id(),
                text('questionClass', {
                    code: true,
                    width: 2,
                }),
                select('locale', 'locale'),
                area('text', LONG, 5),
                area('short', PARAGRAPH, 2),
                tags('tags', 20, 50),
            ],
        },
    ],
    voice: [
        {
            kind: 'lines',
            key: 'rules',
            max: 100,
            maxLength: LINE,
        },
        tags('stopPhrases', 200, SHORT),
        {
            kind: 'list',
            key: 'templates',
            max: 50,
            layout: 'cards',
            title: [
                'id',
                'subject',
            ],
            blank: () => ({
                id: '',
                channel: 'email',
                locale: 'en',
                subject: '',
                text: '',
            }),
            fields: [
                id(),
                select('channel', 'voiceChannel'),
                select('locale', 'locale'),
                text('subject', {
                    width: 6,
                }),
                area('text', LONG, 6),
            ],
        },
        {
            kind: 'list',
            key: 'samples',
            max: 10,
            layout: 'cards',
            title: [
                'text',
            ],
            blank: () => ({
                locale: 'en',
                text: '',
            }),
            fields: [
                select('locale', 'locale'),
                area('text', LONG, 6),
            ],
        },
    ],
    settings: [
        id('template'),
        text('font', {
            maxLength: 64,
            width: 2,
        }),
        select('factsMode', 'factsMode'),
        {
            kind: 'fixed',
            key: 'cvLocale',
            width: 2,
        },
        toggle('cvShowLocation', 3),
        toggle('cvShowPhone', 3),
        {
            kind: 'group',
            key: 'promptAdditions',
            fields: [
                area('cv', 4_000, 4),
                area('letters', 4_000, 4),
            ],
        },
    ],
    baseCv: [
        text('title', {
            maxLength: 200,
            width: 4,
        }),
        text('stackLine', {
            maxLength: LINE,
            width: 6,
        }),
        area('summary', PARAGRAPH, 6),
        {
            kind: 'list',
            key: 'employments',
            max: 50,
            layout: 'cards',
            blank: () => ({
                employmentId: '',
                caseIds: [],
            }),
            fields: [
                {
                    kind: 'employmentRef',
                    key: 'employmentId',
                    width: 4,
                },
                {
                    kind: 'caseRefs',
                    key: 'caseIds',
                    max: 50,
                },
            ],
        },
        {
            kind: 'list',
            key: 'skillRows',
            max: 50,
            layout: 'cards',
            title: [
                'label',
            ],
            blank: () => ({
                label: '',
                items: [],
            }),
            fields: [
                text('label', {
                    maxLength: 100,
                    width: 4,
                }),
                tags('items', 100, 100),
            ],
        },
    ],
    cvRules: [
        area('prompt', PARAGRAPH, 10),
        area('title', LINE, 4),
        area('skillRows', LINE, 4),
        toggle('fillPages', 6),
    ],
}

/**
 * Fields shown in another section than their own: the CV's number of pages (`settings.maxPages`)
 * stands with the CV rules (D-163), where the person sets how the CV is made.
 */
export const MOVED_FIELDS: {
    section: Section
    /** The section (document key) the fields belong to. */
    base: Section
    fields: FieldSpec[]
}[] = [
    {
        section: 'cvRules',
        base: 'settings',
        fields: [
            number('maxPages', 1, 3),
        ],
    },
]

/** `profile.fields` key of a spec: the section, then the keys down to it (a section that is a list has key ""). */
export const textKey = (base: string, key: string) => (key === '' ? base : `${base}.${key}`)

/** Every text key of the form, for the catalogs' test: `[key, kind]`. */
export function specKeys(): [
    string,
    FieldSpec['kind'],
][] {
    const keys: [
        string,
        FieldSpec['kind'],
    ][] = []
    const walk = (fields: FieldSpec[], base: string) => {
        for (const field of fields) {
            const key = textKey(base, field.key)
            keys.push([
                key,
                field.kind,
            ])
            if (field.kind === 'group' || field.kind === 'list') walk(field.fields, key)
        }
    }
    for (const [section, fields] of Object.entries(SECTION_FIELDS)) walk(fields, section)
    for (const moved of MOVED_FIELDS) walk(moved.fields, moved.base)
    return keys
}
