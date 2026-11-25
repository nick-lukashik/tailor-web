// The vacancy part of the mock of tailor-api-gateway: intakes with the stage of each
// item, the base with filters, facets and paging, the card, versions, close and reopen.
// Invented data only. The stages move one step each time the run is read (as a poll
// would see them), so tests need no timers:
//   a link with "needs-text" in it cannot be read (`needs_text`, reason `http_403`);
//   a text with "!fail" in it fails to parse once (a retry parses it);
//   a link the base already has becomes a `duplicate` of that vacancy.
import { randomUUID } from 'node:crypto'

type Stage = 'queued' | 'needs_text' | 'fetched' | 'failed' | 'parsed' | 'in_catalog' | 'duplicate'
type Role = 'frontend' | 'backend' | 'fullstack' | 'ai' | 'mobile' | 'devops' | 'data' | 'qa' | 'management' | 'other'
type Remote = 'remote' | 'hybrid' | 'onsite' | 'unknown'
type Category = 'FE' | 'BE' | 'AR' | 'RE' | 'PF' | 'QA' | 'SE' | 'OW' | 'EE' | 'CO' | 'UX' | 'AI'

type Requirement = {
    id: string
    text: string
    importance: 'must' | 'responsibility' | 'preferred'
    categories: Category[]
    technologies: string[]
    quote: string
}

type Document = {
    formatVersion: 3
    promptVersion: number
    kind: 'general' | 'specific'
    kindReason: string
    title: string | null
    company: string | null
    companyDescription: string | null
    seniority: string | null
    language: string | null
    role: Role
    primaryTech: string | null
    aiRole: boolean
    aiRoleReason: string
    location: string | null
    remote: Remote
    regions: string[]
    employmentType: 'full-time' | 'part-time' | 'contract' | 'freelance' | 'internship' | 'temporary' | null
    salary: {
        min: number | null
        max: number | null
        currency: string | null
        period: 'hour' | 'day' | 'week' | 'month' | 'year' | null
    } | null
    requirementItems: Requirement[]
    skills: {
        name: string
        canonical: string
        required: boolean
        kind: 'technology' | 'keyword'
        /** The label shared by skills of which any one will do ("database" for PostgreSQL or MySQL). */
        oneOf: string | null
    }[]
    requirements: string[]
    responsibilities: string[]
    niceToHave: string[]
    tags: string[]
    applyChannels: {
        kind: 'form' | 'email' | 'telegram' | 'link' | 'other'
        value: string
    }[]
    summary: string
    warnings: string[]
    aiRequirements: boolean
}

type QuoteCheck = {
    total: number
    kept: number
    dropped: {
        id: string
        text: string
        quote: string
    }[]
}

type Version = {
    version: number
    rawId: string
    rawRevision: number
    parseId: string
    formatVersion: number
    promptVersion: number
    model: string
    createdAt: string
    document: Document
    quoteCheck: QuoteCheck
}

type Vacancy = {
    id: string
    state: 'open' | 'closed'
    url: string | null
    duplicateOf: string | null
    sourceKind: string
    createdAt: string
    updatedAt: string
    closedAt: string | null
    versions: Version[]
    rawText: string
    reader: string | null
    /** A parse started by "Parse again": queued, running after one read of its item, done after two. */
    reparse: {
        id: string
        attempt: number
        reads: number
        createdAt: string
    } | null
    applyForm: {
        source: 'greenhouse' | 'lever' | 'ashby' | 'workable' | 'page'
        url: string | null
        fields: {
            key: string
            label: string
            type: 'text' | 'textarea' | 'select' | 'multiselect' | 'boolean' | 'file' | 'other'
            required: boolean
            options?: string[]
        }[]
        updatedAt: string
    } | null
}

type Item = {
    rawId: string
    position: number
    input: 'link' | 'text'
    url: string | null
    stage: Stage
    reason: string | null
    reader: string | null
    text: string
    revision: number
    failOnce: boolean
    parseAttempt: number
    parseId: string | null
    vacancyId: string | null
    similarTo: string | null
    updatedAt: string
}

type Run = {
    id: string
    sourceId: string
    startedBy: string | null
    createdAt: string
    skipped: number
    items: Item[]
    /** The pool's seed made it (as the queue import does), not the person's add form: not among their runs. */
    unlisted?: boolean
}

export type Reply = {
    status: number
    body?: unknown
    /** Plain text instead of JSON (a CV as text). */
    text?: string
    /** A file instead of JSON (a CV's PDF). */
    file?: {
        type: string
        disposition: string
        bytes: Buffer
    }
}

const SOURCE_ID = '00000000-0000-7000-8000-00000000a001'
const MODEL = 'mock-model'

let vacancies: Vacancy[] = []
let runs: Run[] = []

const now = () => new Date().toISOString()
const fail = (status: number, code: string, message: string): Reply => ({
    status,
    body: {
        code,
        message,
    },
})

function requirement(
    index: number,
    text: string,
    importance: Requirement['importance'],
    categories: Category[],
    technologies: string[] = [],
): Requirement {
    return {
        id: `R${index}`,
        text,
        importance,
        categories,
        technologies,
        quote: `${text}.`,
    }
}

/** A skill as a seed writes it: the catalog's spelling and the any-one label are filled in. */
type SkillInput = Omit<Document['skills'][number], 'canonical' | 'oneOf'> & {
    canonical?: string
    oneOf?: string | null
}

/** The catalog's spelling of a few names a posting may write its own way (D-140: the card shows the posting's). */
const CANONICAL: Record<string, string> = {
    Postgres: 'PostgreSQL',
    Node: 'Node.js',
    K8s: 'Kubernetes',
}

const defaultSkills = (primaryTech: string): SkillInput[] => [
    {
        name: primaryTech,
        canonical: '',
        required: true,
        kind: 'technology',
    },
    {
        name: 'Postgres',
        canonical: '',
        required: false,
        kind: 'technology',
        oneOf: 'database',
    },
    {
        name: 'MySQL',
        canonical: '',
        required: false,
        kind: 'technology',
        oneOf: 'database',
    },
    {
        name: 'System design',
        canonical: '',
        required: true,
        kind: 'keyword',
    },
]

function documentOf(
    input: Partial<Omit<Document, 'skills'>> &
        Pick<Document, 'title' | 'company' | 'role'> & {
            skills?: SkillInput[]
        },
): Document {
    const requirementItems = input.requirementItems ?? [
        requirement(
            1,
            `Five years with ${input.primaryTech ?? 'TypeScript'}`,
            'must',
            [
                'BE',
            ],
            [
                input.primaryTech ?? 'TypeScript',
            ],
        ),
        requirement(2, 'Own features from design to release', 'responsibility', [
            'OW',
            'EE',
        ]),
        requirement(
            3,
            'Experience with event-driven systems',
            'preferred',
            [
                'AR',
            ],
            [
                'Kafka',
            ],
        ),
    ]
    return {
        formatVersion: 3,
        promptVersion: 2,
        kind: 'specific',
        kindReason: 'The posting names one role with concrete requirements.',
        companyDescription: `${input.company} builds software for small teams.`,
        seniority: 'senior',
        language: 'en',
        primaryTech: 'TypeScript',
        aiRole: false,
        aiRoleReason: 'The role does not build AI features.',
        location: 'Remote',
        remote: 'remote',
        regions: [
            'EU',
        ],
        employmentType: 'full-time',
        salary: null,
        requirements: requirementItems.filter(item => item.importance === 'must').map(item => item.text),
        responsibilities: requirementItems.filter(item => item.importance === 'responsibility').map(item => item.text),
        niceToHave: requirementItems.filter(item => item.importance === 'preferred').map(item => item.text),
        tags: [
            'b2b',
            'remote',
        ],
        applyChannels: [],
        summary: `${input.company} is hiring a ${input.title ?? 'engineer'}.`,
        warnings: [],
        aiRequirements: false,
        ...input,
        requirementItems,
        skills: (input.skills ?? defaultSkills(input.primaryTech ?? 'TypeScript')).map(skill => ({
            ...skill,
            canonical: skill.canonical || (CANONICAL[skill.name] ?? skill.name),
            oneOf: skill.oneOf ?? null,
        })),
    }
}

function summaryOf(vacancy: Vacancy) {
    const current = vacancy.versions.at(-1) as Version
    const document = current.document
    return {
        id: vacancy.id,
        state: vacancy.state,
        version: current.version,
        url: vacancy.url,
        duplicateOf: vacancy.duplicateOf,
        kind: document.kind,
        title: document.title,
        company: document.company,
        role: document.role,
        primaryTech: document.primaryTech,
        seniority: document.seniority,
        remote: document.remote,
        location: document.location,
        language: document.language,
        aiRole: document.aiRole,
        aiRequirements: document.aiRequirements,
        tags: document.tags,
        technologies: [
            ...new Set(document.requirementItems.flatMap(item => item.technologies)),
        ],
        sourceKind: vacancy.sourceKind,
        createdAt: vacancy.createdAt,
        updatedAt: vacancy.updatedAt,
        closedAt: vacancy.closedAt,
    }
}

const refOf = ({ document: _document, quoteCheck: _quoteCheck, ...ref }: Version) => ref

function addVacancy(input: {
    document: Document
    url?: string | null
    at: string
    rawText?: string
    reader?: string | null
    duplicateOf?: string | null
    quoteCheck?: QuoteCheck
    applyForm?: Vacancy['applyForm']
    versions?: number
}): Vacancy {
    const id = randomUUID()
    const rawId = randomUUID()
    const total = input.document.requirementItems.length + (input.quoteCheck?.dropped.length ?? 0)
    const quoteCheck = input.quoteCheck ?? {
        total,
        kept: total,
        dropped: [],
    }
    const versions: Version[] = Array.from(
        {
            length: input.versions ?? 1,
        },
        (_, index) => ({
            version: index + 1,
            rawId,
            rawRevision: index + 1,
            parseId: randomUUID(),
            formatVersion: 1,
            promptVersion: index === 0 && (input.versions ?? 1) > 1 ? 1 : 2,
            model: MODEL,
            createdAt: new Date(Date.parse(input.at) + index * 3_600_000).toISOString(),
            document:
                index === 0 && (input.versions ?? 1) > 1
                    ? {
                          ...input.document,
                          promptVersion: 1,
                          title: `${input.document.title} (first read)`,
                      }
                    : input.document,
            quoteCheck,
        }),
    )
    const vacancy: Vacancy = {
        id,
        state: 'open',
        url: input.url ?? null,
        duplicateOf: input.duplicateOf ?? null,
        sourceKind: 'manual',
        createdAt: input.at,
        updatedAt: versions.at(-1)?.createdAt ?? input.at,
        closedAt: null,
        versions,
        rawText:
            input.rawText
            ?? [
                `${input.document.title} at ${input.document.company}`,
                '',
                input.document.summary,
                '',
                ...input.document.requirementItems.map(item => item.quote),
            ].join('\n'),
        reader: input.reader ?? (input.url ? 'page' : 'text'),
        applyForm: input.applyForm ?? null,
        reparse: null,
    }
    vacancies = [
        vacancy,
        ...vacancies,
    ]
    return vacancy
}

export function resetVacancies() {
    vacancies = []
    runs = []
    const day = 24 * 3_600_000
    const at = (daysAgo: number) => new Date(Date.parse('2026-02-20T10:00:00.000Z') - daysAgo * day).toISOString()
    // Oldest first: addVacancy puts each new one on top.
    const northwind = addVacancy({
        at: at(9),
        url: 'https://boards.greenhouse.io/northwind/jobs/4417203',
        reader: 'greenhouse',
        versions: 2,
        document: documentOf({
            title: 'Senior Full-Stack Engineer',
            company: 'Northwind Labs',
            role: 'fullstack',
            primaryTech: 'TypeScript',
            location: 'Remote, EU',
            regions: [
                'EU ±3h',
            ],
            salary: {
                min: 6000,
                max: 8000,
                currency: 'USD',
                period: 'month',
            },
            tags: [
                'fintech',
                'b2b',
                'remote',
            ],
            requirementItems: [
                requirement(
                    1,
                    'React and TypeScript, five years or more',
                    'must',
                    [
                        'FE',
                    ],
                    [
                        'React',
                        'TypeScript',
                    ],
                ),
                requirement(
                    2,
                    'Node.js in production',
                    'must',
                    [
                        'BE',
                    ],
                    [
                        'Node.js',
                    ],
                ),
                requirement(
                    3,
                    'PostgreSQL and data modelling',
                    'must',
                    [
                        'BE',
                        'AR',
                    ],
                    [
                        'PostgreSQL',
                    ],
                ),
                requirement(4, 'Build payment flows end to end', 'responsibility', [
                    'EE',
                    'OW',
                ]),
                requirement(
                    5,
                    'NestJS',
                    'preferred',
                    [
                        'BE',
                    ],
                    [
                        'NestJS',
                    ],
                ),
            ],
            skills: [
                {
                    name: 'React',
                    required: true,
                    kind: 'technology',
                },
                {
                    name: 'TypeScript',
                    required: true,
                    kind: 'technology',
                },
                {
                    name: 'Node.js',
                    required: true,
                    kind: 'technology',
                },
                {
                    name: 'NestJS',
                    required: false,
                    kind: 'technology',
                },
                {
                    name: 'Payments',
                    required: true,
                    kind: 'keyword',
                },
            ],
            applyChannels: [
                {
                    kind: 'form',
                    value: 'https://boards.greenhouse.io/northwind/jobs/4417203#app',
                },
            ],
        }),
        quoteCheck: {
            total: 6,
            kept: 5,
            dropped: [
                {
                    id: 'R6',
                    text: 'Kafka or another streaming platform',
                    quote: 'Kafka is used for all event pipelines.',
                },
            ],
        },
        applyForm: {
            source: 'greenhouse',
            url: 'https://boards.greenhouse.io/northwind/jobs/4417203#app',
            updatedAt: at(9),
            fields: [
                {
                    key: 'first_name',
                    label: 'First name',
                    type: 'text',
                    required: true,
                },
                {
                    key: 'last_name',
                    label: 'Last name',
                    type: 'text',
                    required: true,
                },
                {
                    key: 'email',
                    label: 'Email',
                    type: 'text',
                    required: true,
                },
                {
                    key: 'resume',
                    label: 'Resume',
                    type: 'file',
                    required: true,
                },
                {
                    key: 'cover_letter',
                    label: 'Cover letter',
                    type: 'file',
                    required: false,
                },
                {
                    key: 'question_salary',
                    label: 'What are your salary expectations?',
                    type: 'text',
                    required: true,
                },
                {
                    key: 'question_eu',
                    label: 'Are you authorized to work in the EU?',
                    type: 'select',
                    required: true,
                    options: [
                        'Yes',
                        'No',
                    ],
                },
                {
                    key: 'question_sponsorship',
                    label: 'Will you now or in the future require sponsorship?',
                    type: 'boolean',
                    required: true,
                    options: [
                        'Yes',
                        'No',
                    ],
                },
                {
                    key: 'question_why',
                    label: 'Why Northwind?',
                    type: 'textarea',
                    required: false,
                },
                {
                    key: 'question_source',
                    label: 'How did you hear about this job?',
                    type: 'text',
                    required: false,
                },
                {
                    key: 'question_privacy',
                    label: 'I have read the candidate privacy notice.',
                    type: 'select',
                    required: true,
                    options: [
                        'Yes',
                    ],
                },
                {
                    key: 'question_gender',
                    label: 'Gender',
                    type: 'select',
                    required: false,
                    options: [
                        'Male',
                        'Female',
                        'Decline to self-identify',
                    ],
                },
            ],
        },
    })
    addVacancy({
        at: at(8),
        url: 'https://jobs.example.com/quietloop/ai-product-engineer',
        document: documentOf({
            title: 'AI Product Engineer',
            company: 'Quietloop',
            role: 'ai',
            primaryTech: 'Python',
            aiRole: true,
            aiRoleReason: 'The role builds the agent features of the product.',
            aiRequirements: true,
            tags: [
                'ai',
                'agents',
                'remote',
            ],
            requirementItems: [
                requirement(
                    1,
                    'Ship LLM features to production',
                    'must',
                    [
                        'AI',
                    ],
                    [
                        'Python',
                    ],
                ),
                requirement(2, 'Evaluate model output with test sets', 'responsibility', [
                    'AI',
                    'QA',
                ]),
                requirement(
                    3,
                    'Retrieval over company documents',
                    'preferred',
                    [
                        'AI',
                        'BE',
                    ],
                    [
                        'pgvector',
                    ],
                ),
            ],
        }),
    })
    addVacancy({
        at: at(7),
        url: 'https://jobs.example.com/harbor-pine/backend-node',
        document: documentOf({
            title: 'Backend Engineer, Node.js',
            company: 'Harbor & Pine',
            role: 'backend',
            primaryTech: 'Node.js',
            remote: 'hybrid',
            location: 'Berlin',
            tags: [
                'logistics',
                'b2b',
            ],
        }),
    })
    const larkfield = addVacancy({
        at: at(6),
        url: 'https://jobs.example.com/larkfield/frontend-react',
        document: documentOf({
            title: 'Senior Frontend Engineer, React',
            company: 'Larkfield',
            role: 'frontend',
            primaryTech: 'React',
            remote: 'remote',
            location: 'Remote',
            tags: [
                'consumer',
                'remote',
            ],
        }),
    })
    addVacancy({
        at: at(5),
        url: 'https://careers.example.com/larkfield-gmbh/senior-frontend-engineer',
        duplicateOf: larkfield.id,
        document: documentOf({
            title: 'Senior Frontend Engineer, React',
            company: 'Larkfield',
            role: 'frontend',
            primaryTech: 'React',
            remote: 'remote',
            location: 'Remote',
            tags: [
                'consumer',
                'remote',
            ],
        }),
    })
    const tessera = addVacancy({
        at: at(4),
        url: 'https://jobs.example.com/tessera-pay/fullstack-payments',
        document: documentOf({
            title: 'Full-Stack Engineer, Payments',
            company: 'Tessera Pay',
            role: 'fullstack',
            primaryTech: 'Go',
            remote: 'onsite',
            location: 'Lisbon',
            tags: [
                'fintech',
                'payments',
            ],
        }),
    })
    tessera.state = 'closed'
    tessera.closedAt = at(1)
    addVacancy({
        at: at(3),
        url: null,
        reader: 'text',
        document: documentOf({
            title: 'Talent pool: engineers',
            company: 'Mossgate',
            role: 'other',
            kind: 'general',
            kindReason: 'An open application without a specific role.',
            primaryTech: null,
            remote: 'unknown',
            location: null,
            tags: [
                'talent pool',
            ],
        }),
    })
    addVacancy({
        at: at(2),
        url: 'https://jobs.example.com/aldercroft/platform-engineer',
        document: documentOf({
            title: 'Platform Engineer',
            company: 'Aldercroft',
            role: 'devops',
            primaryTech: 'Kubernetes',
            remote: 'remote',
            location: 'Remote, worldwide',
            tags: [
                'infrastructure',
                'remote',
            ],
        }),
    })
    return northwind
}

// --- the base ---

type Query = URLSearchParams

const list = (value: string | null) =>
    (value ?? '')
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)

function matches(vacancy: Vacancy, query: Query): boolean {
    const row = summaryOf(vacancy)
    const document = (vacancy.versions.at(-1) as Version).document
    const state = query.get('state') ?? 'open'
    if (state !== 'all' && row.state !== state) return false
    const kind = query.get('kind')
    if (kind && row.kind !== kind) return false
    const roles = list(query.get('role'))
    if (roles.length && !roles.includes(row.role)) return false
    const techs = list(query.get('primaryTech')).map(tech => tech.toLowerCase())
    if (techs.length && !techs.includes((row.primaryTech ?? '').toLowerCase())) return false
    const tags = list(query.get('tags'))
    if (tags.some(tag => !row.tags.includes(tag))) return false
    const remote = list(query.get('remote'))
    if (remote.length && !remote.includes(row.remote)) return false
    const location = query.get('location')
    if (location && !(row.location ?? '').toLowerCase().includes(location.toLowerCase())) return false
    const ai = query.get('aiRequirements')
    if (ai && String(row.aiRequirements) !== ai) return false
    if (query.get('duplicates') === 'false' && row.duplicateOf) return false
    const q = query.get('q')
    if (q) {
        const haystack = [
            row.title,
            row.company,
            document.summary,
            ...document.skills.map(skill => skill.name),
            ...row.tags,
            ...document.requirementItems.map(item => item.text),
        ]
            .join(' ')
            .toLowerCase()
        if (
            !q
                .toLowerCase()
                .split(/\s+/)
                .filter(Boolean)
                .every(word => haystack.includes(word))
        )
            return false
    }
    return true
}

function listReply(query: Query): Reply {
    const limit = Number(query.get('limit') ?? 30)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        return {
            status: 400,
            body: {
                code: 'VALIDATION_FAILED',
                message: 'Request validation failed',
                details: [
                    {
                        path: 'limit',
                        message: 'Too big: expected number to be <=100',
                    },
                ],
            },
        }
    const found = vacancies.filter(vacancy => matches(vacancy, query))
    const cursor = query.get('cursor')
    const start = cursor ? Number(Buffer.from(cursor, 'base64url').toString()) : 0
    const page = found.slice(start, start + limit)
    const next = start + limit < found.length ? Buffer.from(String(start + limit)).toString('base64url') : null
    return {
        status: 200,
        body: {
            items: page.map(summaryOf),
            total: found.length,
            nextCursor: next,
        },
    }
}

function count(values: string[]) {
    const counts = new Map<string, number>()
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
    return [
        ...counts,
    ]
        .map(([value, n]) => ({
            value,
            count: n,
        }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
}

/** The query without one filter: a facet counts among what the other filters select. */
function without(query: Query, key: string): Query {
    const next = new URLSearchParams(query)
    next.delete(key)
    return next
}

function facets(query: Query): Reply {
    const among = (key: string) => vacancies.filter(vacancy => matches(vacancy, without(query, key))).map(summaryOf)
    return {
        status: 200,
        body: {
            kind: count(among('kind').map(row => row.kind)),
            roles: count(among('role').map(row => row.role)),
            primaryTech: count(
                among('primaryTech').flatMap(row =>
                    row.primaryTech
                        ? [
                              row.primaryTech,
                          ]
                        : [],
                ),
            ),
            tags: count(among('tags').flatMap(row => row.tags)),
            remote: count(among('remote').map(row => row.remote)),
            location: count(
                among('location').flatMap(row =>
                    row.location
                        ? [
                              row.location,
                          ]
                        : [],
                ),
            ),
            aiRequirements: count(among('aiRequirements').map(row => String(row.aiRequirements))),
            total: vacancies.filter(vacancy => matches(vacancy, query)).length,
        },
    }
}

function card(vacancy: Vacancy): Reply {
    const current = vacancy.versions.at(-1) as Version
    return {
        status: 200,
        body: {
            vacancy: summaryOf(vacancy),
            document: current.document,
            source: refOf(current),
            quoteCheck: current.quoteCheck,
            applyForm: vacancy.applyForm,
            versions: vacancy.versions.map(refOf).reverse(),
            duplicates: vacancies
                .filter(
                    other =>
                        other.id !== vacancy.id
                        && (other.duplicateOf === vacancy.id
                            || other.id === vacancy.duplicateOf
                            || (vacancy.duplicateOf !== null && other.duplicateOf === vacancy.duplicateOf)),
                )
                .map(summaryOf),
            raw: {
                id: current.rawId,
                revision: current.rawRevision,
                reader: vacancy.reader,
                url: vacancy.url,
                text: vacancy.rawText,
                newer: false,
            },
            parseReport: {
                requirements: current.quoteCheck,
                skills: {
                    total: current.document.skills.length + 1,
                    kept: current.document.skills.length,
                    respelled: [
                        {
                            from: 'Postgres',
                            to: 'PostgreSQL',
                        },
                    ],
                    rekinded: [],
                    merged: [
                        'Node',
                    ],
                },
            },
            unavailable: [],
        },
    }
}

// --- intakes ---

function itemView(item: Item) {
    const vacancy = item.vacancyId ? vacancies.find(entry => entry.id === item.vacancyId) : undefined
    const document = vacancy?.versions.at(-1)?.document
    return {
        rawId: item.rawId,
        position: item.position,
        input: item.input,
        url: item.url,
        stage: item.stage,
        reason: item.reason,
        reader: item.reader,
        textLength: item.text.length,
        parse: item.parseId
            ? {
                  id: item.parseId,
                  status: item.stage === 'failed' ? 'failed' : item.stage === 'fetched' ? 'running' : 'succeeded',
                  attempt: item.parseAttempt,
                  requirements: document ? document.requirementItems.length : null,
                  quotesNotFound: document ? 0 : null,
              }
            : null,
        vacancy: vacancy
            ? {
                  id: vacancy.id,
                  title: document?.title ?? null,
                  company: document?.company ?? null,
                  similarTo: item.similarTo,
              }
            : null,
        updatedAt: item.updatedAt,
    }
}

const progress = (run: Run) => ({
    run: {
        id: run.id,
        sourceId: run.sourceId,
        startedBy: run.startedBy,
        items: run.items.length,
        skipped: run.skipped,
        createdAt: run.createdAt,
    },
    items: run.items.map(itemView),
    skipped: run.skipped,
    unavailable: [],
})

/** Title and company of a vacancy read from an item: from its link's path, or its text's first line. */
function guess(item: Item): Pick<Document, 'title' | 'company'> {
    if (item.input === 'text' || !item.url) {
        const [first = 'Software Engineer'] = item.text.split('\n')
        const [title, company] = first.split(/ at | · /)
        return {
            title: (title ?? first).trim().slice(0, 120),
            company: (company ?? 'Example Co').trim(),
        }
    }
    const parts = new URL(item.url).pathname.split('/').filter(Boolean)
    const words = (slug: string | undefined) =>
        (slug ?? '')
            .split(/[-_]/)
            .filter(Boolean)
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ')
    return {
        title: words(parts.at(-1)) || 'Software Engineer',
        company: words(parts.at(-2)) || 'Example Co',
    }
}

/** One step further for every item that waits for the system. */
function advance(run: Run) {
    for (const item of run.items) {
        const at = now()
        switch (item.stage) {
            case 'queued':
                if (item.url?.includes('needs-text')) {
                    item.stage = 'needs_text'
                    item.reason = 'http_403'
                } else {
                    item.stage = 'fetched'
                    item.reader = 'page'
                    item.text = `${guess(item).title} at ${guess(item).company}\n\nRead from ${item.url}.`
                    item.revision += 1
                    item.parseId = randomUUID()
                    item.parseAttempt = 1
                }
                break
            case 'fetched':
                if (item.failOnce) {
                    item.failOnce = false
                    item.stage = 'failed'
                    item.reason = 'model_output_invalid'
                } else item.stage = 'parsed'
                break
            case 'parsed': {
                const known = item.url ? vacancies.find(vacancy => vacancy.url === item.url) : undefined
                if (known) {
                    item.stage = 'duplicate'
                    item.vacancyId = known.id
                    item.similarTo = known.id
                } else {
                    const { title, company } = guess(item)
                    const created = addVacancy({
                        at,
                        url: item.url,
                        rawText: item.text,
                        reader: item.reader,
                        document: documentOf({
                            title,
                            company,
                            role: 'fullstack',
                        }),
                    })
                    item.stage = 'in_catalog'
                    item.vacancyId = created.id
                }
                break
            }
            default:
                continue
        }
        item.updatedAt = at
    }
}

function startRun(
    entries: {
        url?: string
        text?: string
    }[],
    skipped = 0,
): Run {
    const run: Run = {
        id: randomUUID(),
        sourceId: SOURCE_ID,
        startedBy: null,
        createdAt: now(),
        skipped,
        items: entries.map((entry, position) => {
            const text = (entry.text ?? '').trim()
            return {
                rawId: randomUUID(),
                position,
                input: text ? 'text' : 'link',
                url: entry.url ?? null,
                stage: text ? 'fetched' : 'queued',
                reason: null,
                reader: text ? 'text' : null,
                text,
                revision: text ? 1 : 0,
                failOnce: text.includes('!fail'),
                parseAttempt: text ? 1 : 0,
                parseId: text ? randomUUID() : null,
                vacancyId: null,
                similarTo: null,
                updatedAt: now(),
            }
        }),
    }
    runs = [
        run,
        ...runs,
    ]
    return run
}

const isUrl = (value: unknown) => {
    if (typeof value !== 'string') return false
    try {
        return /^https?:$/.test(new URL(value).protocol)
    } catch {
        return false
    }
}

function entriesOf(body: unknown):
    | {
          url?: string
          text?: string
      }[]
    | Reply {
    const items = (
        body as
            | {
                  items?: unknown
              }
            | undefined
    )?.items
    if (!Array.isArray(items) || items.length < 1 || items.length > 200)
        return {
            status: 400,
            body: {
                code: 'VALIDATION_FAILED',
                message: 'Request validation failed',
                details: [
                    {
                        path: 'items',
                        message: 'Too small: expected array to have >=1 items',
                    },
                ],
            },
        }
    const details: {
        path: string
        message: string
    }[] = []
    const entries = items.map((raw, index) => {
        const entry = (raw ?? {}) as {
            url?: unknown
            text?: unknown
        }
        if (entry.url !== undefined && !isUrl(entry.url))
            details.push({
                path: `items.${index}.url`,
                message: 'Invalid URL',
            })
        const text = typeof entry.text === 'string' ? entry.text : ''
        if (entry.url === undefined && text.trim() === '')
            details.push({
                path: `items.${index}`,
                message: 'A vacancy needs a link or its text',
            })
        return {
            url: typeof entry.url === 'string' ? entry.url : undefined,
            text,
        }
    })
    if (details.length)
        return {
            status: 400,
            body: {
                code: 'VALIDATION_FAILED',
                message: 'Request validation failed',
                details,
            },
        }
    return entries
}

const parseView = (vacancy: Vacancy, reparse: NonNullable<Vacancy['reparse']>) => {
    const current = vacancy.versions.at(-1) as Version
    const status = reparse.reads === 0 ? 'queued' : reparse.reads === 1 ? 'running' : 'succeeded'
    return {
        id: reparse.id,
        rawId: current.rawId,
        rawRevision: current.rawRevision,
        attempt: reparse.attempt,
        status,
        failureCode: null,
        formatVersion: current.formatVersion,
        promptVersion: current.promptVersion,
        model: MODEL,
        effort: 'low',
        reusedFrom: null,
        requirements: status === 'succeeded' ? current.document.requirementItems.length : null,
        quotesNotFound: status === 'succeeded' ? current.quoteCheck.dropped.length : null,
        createdAt: reparse.createdAt,
        finishedAt: status === 'succeeded' ? now() : null,
    }
}

/**
 * The raw item a seeded vacancy was parsed from: read after "Parse again", it moves the parse on
 * (queued, running, done); when done the vacancy gets a new version from it.
 */
function vacancyItem(rawId: string) {
    const vacancy = vacancies.find(entry => entry.versions.some(version => version.rawId === rawId))
    if (!vacancy) return null
    const current = vacancy.versions.at(-1) as Version
    const reparse = vacancy.reparse
    if (reparse && reparse.reads < 2) {
        reparse.reads += 1
        if (reparse.reads === 2) {
            vacancy.versions.push({
                ...current,
                version: current.version + 1,
                parseId: reparse.id,
                promptVersion: current.promptVersion + 1,
                createdAt: now(),
                document: {
                    ...current.document,
                    promptVersion: current.promptVersion + 1,
                },
            })
            vacancy.updatedAt = now()
        }
    }
    const parse = reparse ? parseView(vacancy, reparse) : null
    const latest = vacancy.versions.at(-1) as Version
    return {
        rawId,
        position: 0,
        input: vacancy.reader === 'text' ? 'text' : 'link',
        url: vacancy.url,
        stage: parse && parse.status !== 'succeeded' ? 'fetched' : 'in_catalog',
        reason: null,
        reader: vacancy.reader,
        textLength: vacancy.rawText.length,
        parse: {
            id: parse?.id ?? latest.parseId,
            status: parse?.status ?? 'succeeded',
            attempt: parse?.attempt ?? 1,
            requirements: latest.document.requirementItems.length,
            quotesNotFound: latest.quoteCheck.dropped.length,
        },
        vacancy: {
            id: vacancy.id,
            title: latest.document.title,
            company: latest.document.company,
            similarTo: vacancy.duplicateOf,
        },
        updatedAt: vacancy.updatedAt,
    }
}

function findItem(rawId: string) {
    for (const run of runs) {
        const item = run.items.find(entry => entry.rawId === rawId)
        if (item) return item
    }
    return undefined
}

/** The answer to a vacancy route of the gateway (`path` without `/api/v1`), or null when it is not one. */
export function handleVacancies(method: string, path: string, query: Query, body: unknown): Reply | null {
    if (!path.startsWith('/vacancies')) return null
    if (method === 'POST' && path === '/vacancies/intake') {
        const entries = entriesOf(body)
        if (!Array.isArray(entries)) return entries
        return {
            status: 201,
            body: progress(startRun(entries)),
        }
    }
    if (method === 'POST' && path === '/vacancies/intake/import') {
        const file = (
            body as
                | {
                      file?: unknown
                  }
                | undefined
        )?.file
        const record = (file ?? {}) as Record<string, unknown>
        const list = Array.isArray(file)
            ? file
            : Array.isArray(record.items)
              ? record.items
              : Array.isArray(record.vacancies)
                ? record.vacancies
                : file && typeof file === 'object'
                  ? [
                        file,
                    ]
                  : []
        const entries = list.flatMap(raw => {
            const entry = (raw ?? {}) as Record<string, unknown>
            const url = entry.url ?? entry.link
            const text = entry.text ?? entry.rawText
            return isUrl(url) || (typeof text === 'string' && text.trim())
                ? [
                      {
                          url: isUrl(url) ? (url as string) : undefined,
                          text: typeof text === 'string' ? text : '',
                      },
                  ]
                : []
        })
        if (entries.length === 0) return fail(400, 'VALIDATION_FAILED', 'The file has no vacancy with a link or a text')
        return {
            status: 201,
            body: progress(startRun(entries, list.length - entries.length)),
        }
    }
    if (method === 'GET' && path === '/vacancies/intake') {
        return {
            status: 200,
            body: {
                items: runs.filter(run => !run.unlisted).map(run => progress(run).run),
            },
        }
    }
    const itemPath = /^\/vacancies\/intake\/items\/([^/]+)(\/text|\/retry)?$/.exec(path)
    if (itemPath) {
        const rawId = decodeURIComponent(itemPath[1] ?? '')
        const item = findItem(rawId)
        if (!item && method === 'GET' && !itemPath[2]) {
            const seeded = vacancyItem(rawId)
            if (seeded)
                return {
                    status: 200,
                    body: seeded,
                }
        }
        if (!item) return fail(404, 'NOT_FOUND', 'Intake item not found')
        if (method === 'GET' && !itemPath[2])
            return {
                status: 200,
                body: itemView(item),
            }
        if (method === 'POST' && itemPath[2] === '/text') {
            const text = (
                body as
                    | {
                          text?: unknown
                      }
                    | undefined
            )?.text
            if (typeof text !== 'string' || text.trim() === '')
                return {
                    status: 400,
                    body: {
                        code: 'VALIDATION_FAILED',
                        message: 'Request validation failed',
                        details: [
                            {
                                path: 'text',
                                message: 'Too small: expected string to have >=1 characters',
                            },
                        ],
                    },
                }
            if (item.stage === 'queued') return fail(409, 'CONFLICT', 'The link is being read')
            item.text = text.trim()
            item.revision += 1
            item.reader = 'text'
            item.reason = null
            item.stage = 'fetched'
            item.failOnce = text.includes('!fail')
            item.parseId = randomUUID()
            item.parseAttempt = 1
            item.updatedAt = now()
            return {
                status: 200,
                body: itemView(item),
            }
        }
        if (method === 'POST' && itemPath[2] === '/retry') {
            if (item.stage === 'needs_text') {
                item.stage = 'queued'
                item.reason = null
                // A link read again still cannot be read: the hook word stays in it.
            } else if (item.stage === 'failed') {
                item.stage = 'fetched'
                item.reason = null
                item.parseAttempt += 1
            } else return fail(409, 'CONFLICT', `An item at stage ${item.stage} cannot be retried`)
            item.updatedAt = now()
            return {
                status: 200,
                body: itemView(item),
            }
        }
    }
    const runPath = /^\/vacancies\/intake\/([^/]+)$/.exec(path)
    if (method === 'GET' && runPath) {
        const run = runs.find(entry => entry.id === decodeURIComponent(runPath[1] ?? ''))
        if (!run) return fail(404, 'NOT_FOUND', 'Intake not found')
        advance(run)
        return {
            status: 200,
            body: progress(run),
        }
    }
    if (method === 'GET' && path === '/vacancies') return listReply(query)
    if (method === 'GET' && path === '/vacancies/facets') return facets(query)
    const vacancyPath = /^\/vacancies\/([^/]+)(?:\/(close|reopen|reparse)|\/versions\/(\d+))?$/.exec(path)
    if (vacancyPath) {
        const vacancy = vacancies.find(entry => entry.id === decodeURIComponent(vacancyPath[1] ?? ''))
        if (!vacancy) return fail(404, 'NOT_FOUND', 'Vacancy not found')
        if (method === 'POST' && vacancyPath[2] === 'reparse') {
            if (vacancy.reparse && vacancy.reparse.reads < 2) return fail(409, 'CONFLICT', 'A parse is under way')
            vacancy.reparse = {
                id: randomUUID(),
                attempt: (vacancy.reparse?.attempt ?? 1) + 1,
                reads: 0,
                createdAt: now(),
            }
            return {
                status: 202,
                body: parseView(vacancy, vacancy.reparse),
            }
        }
        if (method === 'GET' && vacancyPath[3]) {
            const version = vacancy.versions.find(entry => entry.version === Number(vacancyPath[3]))
            if (!version) return fail(404, 'NOT_FOUND', 'Vacancy version not found')
            return {
                status: 200,
                body: version,
            }
        }
        if (method === 'POST' && vacancyPath[2]) {
            const close = vacancyPath[2] === 'close'
            vacancy.state = close ? 'closed' : 'open'
            vacancy.closedAt = close ? now() : null
            vacancy.updatedAt = now()
            return {
                status: 200,
                body: summaryOf(vacancy),
            }
        }
        if (method === 'GET' && !vacancyPath[2]) return card(vacancy)
    }
    return null
}

/** For tests: the seeded vacancies by company. */
/** Test hook: the base is empty (the first visit). */
export function clearVacancies() {
    vacancies = []
    runs = []
}

/** Test hook: `count` more open vacancies, for paging. */
export function addMany(count: number) {
    const start = Date.parse('2025-12-01T10:00:00.000Z')
    for (let index = 0; index < count; index++)
        addVacancy({
            at: new Date(start + index * 60_000).toISOString(),
            url: `https://jobs.example.com/filler/${index + 1}`,
            document: documentOf({
                title: `Filler Engineer ${index + 1}`,
                company: `Filler ${index + 1}`,
                role: 'backend',
                primaryTech: 'Go',
                remote: 'remote',
                location: 'EU',
                tags: [
                    'filler',
                ],
            }),
        })
}

export const seededVacancy = (company: string) =>
    vacancies.find(vacancy => (vacancy.versions.at(-1) as Version).document.company === company)?.id ?? null

/** What the pool keeps of a vacancy (tailor-api-tracker's copy), with its requirements for a match. */
export function vacancyForPool(id: string) {
    const vacancy = vacancies.find(entry => entry.id === id)
    if (!vacancy) return null
    const row = summaryOf(vacancy)
    return {
        summary: {
            id: row.id,
            version: row.version,
            state: row.state,
            url: row.url,
            title: row.title,
            company: row.company,
            role: row.role,
            primaryTech: row.primaryTech,
            remote: row.remote,
            location: row.location,
            aiRequirements: row.aiRequirements,
            technologies: row.technologies,
            duplicateOf: row.duplicateOf,
        },
        requirements: (vacancy.versions.at(-1) as Version).document.requirementItems,
    }
}

/** The vacancy of the base read from a link, if any. */
export const vacancyByUrl = (url: string) => vacancies.find(vacancy => vacancy.url === url)?.id ?? null

/** The pool's seed: links that could not be read, waiting for the person's text (one run of them). */
export function seedNeedsText(urls: string[]): string[] {
    const run = startRun(
        urls.map(url => ({
            url,
        })),
    )
    run.createdAt = new Date(Date.now() - 3 * 86_400_000).toISOString()
    run.unlisted = true
    for (const item of run.items) {
        item.stage = 'needs_text'
        item.reason = url403(item.url)
    }
    return run.items.map(item => item.rawId)
}

const url403 = (url: string | null) => (url?.includes('t.me') ? 'blocked' : 'http_403')

/** `GET /pool/needs-text`: the sources' items that wait for a text, as the gateway's RawItem. */
export function needsTextItems() {
    return runs.flatMap(run =>
        run.items
            .filter(item => item.stage === 'needs_text')
            .map(item => ({
                id: item.rawId,
                runId: run.id,
                sourceId: run.sourceId,
                addedBy: null,
                position: item.position,
                input: item.input,
                url: item.url,
                urlKey: item.url,
                state: 'needs_text' as const,
                reason: item.reason,
                reader: item.reader,
                revision: item.revision,
                textLength: item.text.length,
                textSha256: null,
                createdAt: run.createdAt,
                updatedAt: item.updatedAt,
            })),
    )
}
