// The person's pool as tailor-api-gateway serves it (tailor-api-tracker and the matches of
// tailor-api-generator), in memory. Invented data on top of the seeded vacancies.
//
// Rules: a new application is matched at once; a match moves queued → running → done on
// each read of its application. A row of an imported queue whose link is a vacancy of the
// base is linked (or the same as the application the person has for it), a row with another
// link waits for its vacancy, a row without a link has none.
import { randomUUID } from 'node:crypto'
import { type AgendaRow, handleAgenda, type PoolAccess, quietInterviews, recordsOf, resetAgenda } from './agenda.ts'
import { pdfOf, pngOf } from './files.ts'
import { type PackContext, packRoute, resetPacks, seedPack } from './packs.ts'
import { needsTextItems, type Reply, seededVacancy, seedNeedsText, vacancyByUrl, vacancyForPool } from './vacancies.ts'

const STATUSES = [
    'new',
    'to_apply',
    'applied',
    'hr',
    'tech',
    'final',
    'offer',
    'rejected',
    'ghosted',
    'skipped',
] as const
type Status = (typeof STATUSES)[number]
type Group = 'A' | 'B' | 'C' | 'D'
type Fit = 'strong' | 'partial' | 'weak'
type Coverage = 'closed' | 'partial' | 'missing'
type CvVariant = 'with_ai_only' | 'without_ai_only'

type RedFlag = {
    /** `check`: something to ask before applying, not a reason against. */
    kind: 'office' | 'location' | 'salary' | 'profession' | 'language' | 'other' | 'check'
    text: string
    quote: string | null
    by: 'code' | 'model'
}

type MatchRun = {
    id: string
    vacancyId: string
    applicationId: string
    status: 'queued' | 'running' | 'succeeded' | 'failed'
    reads: number
    createdAt: string
    finishedAt: string | null
    plan: Plan
}

/** What a match will say: the coverage of each requirement in turn, the group, the flags. */
type Plan = {
    coverage: Coverage[]
    modelGroup: Group
    redFlags: RedFlag[]
    missingSkills: string[]
}

type CvRun = {
    id: string
    version: number
    status: 'queued' | 'composing' | 'checking' | 'rendering' | 'ready' | 'failed'
    reads: number
    fails: boolean
    matchId: string
    profileVersion: number
    vacancyVersion: number
    createdAt: string
    finishedAt: string | null
}

type Event = {
    id: string
    kind: string
    from: string | null
    to: string | null
    by: string | null
    at: string
    /** `interview` for a status an interview moved; null for the person's own change. */
    cause: string | null
}

type Row = {
    id: string
    vacancyId: string | null
    rawId: string | null
    label: string | null
    status: Status
    group: Group | null
    priority: number | null
    notes: string
    cvVariant: CvVariant | null
    externalRef: string | null
    sameAs: string | null
    imported: {
        source: string
        ref: string
        columns: Record<string, string | number | boolean | null>
    } | null
    revision: number
    createdAt: string
    updatedAt: string
    statusChangedAt: string
    /** The last thing that happened (status, interview, task, follow-up): "no answer?" counts from it. */
    activityAt: string
    history: Event[]
    matches: MatchRun[]
    cvs: CvRun[]
}

const PERSON = '00000000-0000-7000-8000-000000000001'
const PROFILE_VERSION = 3
const MODEL = 'mock-model'
const PAST_APPLIED: Status[] = [
    'applied',
    'hr',
    'tech',
    'final',
    'offer',
    'rejected',
    'ghosted',
]
const CASES = [
    'c1',
    'c2',
    'c3',
    'c4',
    'c5',
]

let rows: Row[] = []
let failNext = false

/** Test hook: the next CV version fails. */
export function failNextCv() {
    failNext = true
}

const now = () => new Date().toISOString()
const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): Reply => ({
    status,
    body: {
        code,
        message,
        ...extra,
    },
})
const companyKey = (name: string | null | undefined) =>
    (name ?? '')
        .toLowerCase()
        .replace(/\b(gmbh|inc|ltd|llc|ag|bv)\b/g, '')
        .replace(/[^a-z0-9]+/g, '')

function event(
    row: Row,
    kind: string,
    from: string | null,
    to: string | null,
    by: string | null = PERSON,
    at = now(),
    cause: string | null = null,
) {
    row.history.push({
        id: randomUUID(),
        kind,
        from,
        to,
        by,
        at,
        cause,
    })
}

// --- matches ---

function resultOf(run: MatchRun) {
    const vacancy = vacancyForPool(run.vacancyId)
    let mustIndex = 0
    const requirements = (vacancy?.requirements ?? []).map((item, index) => {
        // The plan's coverage goes to the must requirements in turn; the rest are closed.
        const coverage: Coverage =
            item.importance === 'must'
                ? (run.plan.coverage[mustIndex++ % run.plan.coverage.length] ?? 'closed')
                : 'closed'
        const caseIds =
            coverage === 'missing'
                ? []
                : [
                      CASES[index % CASES.length] as string,
                      ...(coverage === 'closed'
                          ? [
                                CASES[(index + 2) % CASES.length] as string,
                            ]
                          : []),
                  ]
        return {
            id: item.id,
            text: item.text,
            importance: item.importance,
            coverage,
            caseIds,
            why:
                coverage === 'closed'
                    ? `Shown in the cases: ${item.text.toLowerCase()}.`
                    : coverage === 'partial'
                      ? 'Close work is shown, not this exact one.'
                      : 'No case shows it.',
            inBaseCv: coverage === 'closed',
        }
    })
    const musts = requirements.filter(item => item.importance === 'must')
    const closed = musts.filter(item => item.coverage === 'closed').length
    const partial = musts.filter(item => item.coverage === 'partial').length
    const missing = musts.length - closed - partial
    const score = musts.length ? Math.round(((closed + partial / 2) / musts.length) * 1000) / 1000 : 1
    const fit: Fit = closed === musts.length ? 'strong' : score >= 0.5 ? 'partial' : 'weak'
    const uncovered = musts.filter(item => !(item.coverage === 'closed' && item.inBaseCv)).map(item => item.id)
    const coversMusts = uncovered.length === 0 && run.plan.missingSkills.length === 0
    const ruling = run.plan.redFlags.find(
        flag => flag.kind !== 'other' && flag.kind !== 'language' && flag.kind !== 'check',
    )
    const group: Group = ruling
        ? 'D'
        : coversMusts && run.plan.redFlags.every(flag => flag.kind === 'check')
          ? 'A'
          : 'B'
    const groupRule = ruling
        ? `D: a red flag rules it out (${ruling.kind})`
        : group === 'A'
          ? 'A: the base CV covers every must and there is no red flag'
          : `B: the base CV does not cover ${[
                ...uncovered,
                ...run.plan.missingSkills,
            ].join(', ')}`
    return {
        formatVersion: 3 as const,
        requirements,
        counts: {
            must: musts.length,
            mustClosed: closed,
            mustPartial: partial,
            mustMissing: missing,
        },
        score,
        fit,
        missingSkills: run.plan.missingSkills,
        missingNiceSkills: [
            'GraphQL',
        ],
        baseCv: {
            withAiOnly: vacancy?.summary.aiRequirements ?? false,
            coversMusts,
            uncovered,
            missingSkills: run.plan.missingSkills,
        },
        redFlags: run.plan.redFlags,
        group,
        groupRule,
        modelGroup: run.plan.modelGroup,
        modelGroupReason:
            run.plan.modelGroup === group
                ? 'The same as the rule.'
                : 'The model reads the fit differently from the rule.',
        summary: `${fit === 'strong' ? 'A strong' : fit === 'partial' ? 'A partial' : 'A weak'} match: ${closed} of ${musts.length} must requirements are closed by cases.`,
        corrections: [],
    }
}

function matchView(run: MatchRun) {
    const done = run.status === 'succeeded'
    const result = done ? resultOf(run) : null
    return {
        id: run.id,
        vacancyId: run.vacancyId,
        applicationId: run.applicationId,
        status: run.status,
        failureCode: null,
        versions: {
            prompt: 1,
            format: 1,
            model: MODEL,
            profile: PROFILE_VERSION,
            vacancy: vacancyForPool(run.vacancyId)?.summary.version ?? null,
        },
        group: result?.group ?? null,
        fit: result?.fit ?? null,
        score: result?.score ?? null,
        baseCvCoversMusts: result?.baseCv.coversMusts ?? null,
        result,
        reusedFrom: null,
        origin: 'person',
        createdAt: run.createdAt,
        finishedAt: run.finishedAt,
    }
}

function summaryOfMatch(run: MatchRun | undefined) {
    if (!run) return null
    const result = resultOf(run)
    return {
        matchId: run.id,
        vacancyVersion: vacancyForPool(run.vacancyId)?.summary.version ?? 1,
        profileVersion: PROFILE_VERSION,
        group: result.group,
        fit: result.fit,
        score: result.score,
        baseCvCoversMusts: result.baseCv.coversMusts,
        missingSkills: result.missingSkills,
        redFlags: result.redFlags.map(flag => flag.kind),
        finishedAt: run.finishedAt ?? run.createdAt,
    }
}

const latestDone = (row: Row) => row.matches.filter(run => run.status === 'succeeded').at(-1)
const underWay = (row: Row) => row.matches.find(run => run.status === 'queued' || run.status === 'running')

function startMatch(row: Row, plan?: Plan, at = now()): MatchRun {
    const run: MatchRun = {
        id: randomUUID(),
        vacancyId: row.vacancyId as string,
        applicationId: row.id,
        status: 'queued',
        reads: 0,
        createdAt: at,
        finishedAt: null,
        plan: plan
            ?? latestDone(row)?.plan ?? {
                coverage: [
                    'closed',
                    'closed',
                    'partial',
                ],
                modelGroup: 'B',
                redFlags: [],
                missingSkills: [],
            },
    }
    row.matches.push(run)
    return run
}

/** A read of the application moves its match on: queued, running, done. */
function advance(row: Row) {
    const run = underWay(row)
    if (!run) return
    run.reads += 1
    if (run.reads === 1) run.status = 'running'
    else {
        run.status = 'succeeded'
        run.finishedAt = now()
        const summary = summaryOfMatch(run)
        event(row, 'match', null, `${summary?.group}/${summary?.fit}`, null)
        row.updatedAt = now()
    }
}

function finished(row: Row, plan: Plan, at: string) {
    const run = startMatch(row, plan, at)
    run.status = 'succeeded'
    run.reads = 2
    run.finishedAt = at
    const summary = summaryOfMatch(run)
    event(row, 'match', null, `${summary?.group}/${summary?.fit}`, null, at)
}

// --- CVs ---

const CV_PUBLIC = 'https://cv.example.com'
const CV_STEPS = [
    'queued',
    'composing',
    'checking',
    'rendering',
] as const

/** A version's text in print order: the bullets change with the version, so two can be compared. */
function cvTextOf(row: Row, run: CvRun) {
    const later = run.version > 1
    return [
        'Alex Example',
        cvTitle(row),
        'Berlin, Germany · alex@example.com',
        '',
        'SUMMARY',
        later
            ? 'Senior engineer with 8 years of TypeScript, React and Node.js, owning payments features end to end.'
            : 'Senior engineer with 8 years of TypeScript, React and Node.js.',
        '',
        'EXPERIENCE',
        'Senior Engineer, Acme Print · 2021 – now',
        '• Rebuilt the checkout on React; conversion grew by 12%.',
        later
            ? '• Cut page load time in half by splitting the bundle and caching the catalog.'
            : '• Cut page load time in half.',
        '• Moved the order service to Node.js and PostgreSQL.',
        ...(later
            ? [
                  '• Added idempotent webhooks to the payment flow.',
              ]
            : []),
        '',
        'SKILLS',
        'TypeScript, React, Node.js, PostgreSQL, Payments',
    ].join('\n')
}

/** What the check and the fit said of a ready version (invented, the shape the generator keeps). */
function cvReportOf(run: CvRun) {
    return {
        check: {
            rounds: run.version > 1 ? 2 : 1,
            checked: 4,
            flagged:
                run.version > 1
                    ? [
                          {
                              caseId: 'c2',
                              problems: [
                                  'Names a cache the case does not mention',
                              ],
                              outcome: 'rewritten',
                          },
                          {
                              caseId: 'c3',
                              problems: [
                                  'A figure that is not in the case: 40%',
                              ],
                              outcome: 'case_text',
                          },
                      ]
                    : [],
            answers: [],
        },
        fit: {
            builds: run.version > 1 ? 3 : 2,
            nearMiss: false,
            extrasOffered: 2,
            extrasAdded:
                run.version > 1
                    ? [
                          'c5',
                      ]
                    : [],
            lastPageFill: run.version > 1 ? 0.87 : 0.64,
        },
    }
}

/** The pool row's newest CV version, whatever its stage. */
function cvSummaryOf(row: Row) {
    const run = row.cvs.at(-1)
    if (!run) return null
    return {
        applicationId: row.id,
        id: run.id,
        version: run.version,
        status: run.status,
        pages: run.status === 'ready' ? 2 : null,
        title: run.status === 'ready' ? cvTitle(row) : null,
        createdAt: run.createdAt,
        finishedAt: run.finishedAt,
    }
}

const cvTitle = (row: Row) => vacancyForPool(row.vacancyId ?? '')?.summary.title ?? 'Senior Software Engineer'
const fileName = (row: Row) =>
    `Alex-Example-${cvTitle(row)
        .replace(/[^A-Za-z0-9]+/g, '-')
        .replace(/-+$/, '')}-CV.pdf`

function cvView(row: Row, run: CvRun) {
    const vacancy = row.vacancyId ? vacancyForPool(row.vacancyId) : null
    const ready = run.status === 'ready'
    const withAiOnly = vacancy?.summary.aiRequirements ?? false
    return {
        id: run.id,
        applicationId: row.id,
        vacancyId: row.vacancyId as string,
        version: run.version,
        status: run.status,
        failureCode: run.status === 'failed' ? 'fit_failed' : null,
        matchId: run.matchId,
        versions: {
            prompt: 1,
            model: MODEL,
            profile: run.profileVersion,
            vacancy: run.vacancyVersion,
        },
        title: ready ? cvTitle(row) : null,
        withAiOnly: run.status === 'queued' ? null : withAiOnly,
        inputs:
            run.status === 'queued'
                ? null
                : {
                      matchId: run.matchId,
                      matchProfileVersion: run.profileVersion,
                      general: false,
                      title: cvTitle(row),
                      aiRole: vacancy?.summary.role === 'ai',
                      withAiOnly,
                      employments: [
                          {
                              employmentId: 'acme',
                              target: 5,
                              min: 3,
                              suggested: [
                                  'c1',
                                  'c3',
                                  'c2',
                              ],
                              offered: [
                                  'c1',
                                  'c2',
                                  'c3',
                              ],
                          },
                          ...(withAiOnly
                              ? [
                                    {
                                        employmentId: 'botlab',
                                        target: 2,
                                        min: 1,
                                        suggested: [
                                            'c4',
                                        ],
                                        offered: [
                                            'c4',
                                            'c5',
                                        ],
                                    },
                                ]
                              : []),
                      ],
                      vacancySkills: (vacancy?.summary.technologies ?? []).map(name => ({
                          name,
                          required: true,
                          row: 'Languages and frameworks',
                          kind: 'technology' as const,
                      })),
                  },
        pages: ready ? 2 : null,
        file: ready
            ? {
                  name: fileName(row),
                  size: 48_213,
                  publicUrl: `${CV_PUBLIC}/${row.id}/${fileName(row)}`,
              }
            : null,
        report: ready ? cvReportOf(run) : null,
        origin: 'person',
        createdAt: run.createdAt,
        finishedAt: run.finishedAt,
    }
}

const newestReadyCv = (row: Row) => row.cvs.filter(run => run.status === 'ready').at(-1)
const cvUnderWay = (row: Row) => row.cvs.find(run => run.status !== 'ready' && run.status !== 'failed')

/** A read moves a CV on: queued, composing, rendering, then ready (or failed when told so). */
function advanceCv(row: Row) {
    const run = cvUnderWay(row)
    if (!run) return
    run.reads += 1
    const step = CV_STEPS[run.reads]
    if (step) run.status = step
    else {
        run.status = run.fails ? 'failed' : 'ready'
        run.finishedAt = now()
        row.updatedAt = now()
    }
}

function startCv(row: Row, at = now()): CvRun {
    const match = latestDone(row) as MatchRun
    const run: CvRun = {
        id: randomUUID(),
        version: row.cvs.length + 1,
        status: 'queued',
        reads: 0,
        fails: failNext,
        matchId: match.id,
        profileVersion: PROFILE_VERSION,
        vacancyVersion: vacancyForPool(row.vacancyId as string)?.summary.version ?? 1,
        createdAt: at,
        finishedAt: null,
    }
    failNext = false
    row.cvs.push(run)
    return run
}

function readyCv(row: Row, at: string, profileVersion: number) {
    const run = startCv(row, at)
    run.status = 'ready'
    run.reads = CV_STEPS.length
    run.profileVersion = profileVersion
    run.finishedAt = at
}

// --- views ---

function view(row: Row) {
    const vacancy = row.vacancyId ? vacancyForPool(row.vacancyId) : null
    return {
        id: row.id,
        vacancyId: row.vacancyId,
        rawId: row.rawId,
        label: row.label,
        status: row.status,
        group: row.group,
        priority: row.priority,
        notes: row.notes,
        cvVariant: row.cvVariant,
        externalRef: row.externalRef,
        sameAs: row.sameAs,
        vacancy: vacancy?.summary ?? null,
        match: summaryOfMatch(latestDone(row)),
        imported: row.imported,
        revision: row.revision,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        statusChangedAt: row.statusChangedAt,
        activityAt: row.activityAt,
    }
}

const companyOf = (row: Row) =>
    companyKey(row.vacancyId ? vacancyForPool(row.vacancyId)?.summary.company : row.label?.split(' — ')[0])

const appliedBefore = (key: string, except?: string) =>
    key ? rows.filter(row => row.id !== except && companyOf(row) === key && PAST_APPLIED.includes(row.status)) : []

function applicationView(row: Row) {
    const done = latestDone(row)
    const moving = underWay(row)
    return {
        application: view(row),
        history: row.history,
        appliedBefore: appliedBefore(companyOf(row), row.id).map(view),
        sameAs: rows.filter(other => other.sameAs === row.id).map(view),
        match: done ? matchView(done) : null,
        matchUnderWay: moving ? matchView(moving) : null,
        cv: newestReadyCv(row) ? cvView(row, newestReadyCv(row) as CvRun) : null,
        cvUnderWay: cvUnderWay(row) ? cvView(row, cvUnderWay(row) as CvRun) : null,
        ...recordsOf(row.id),
        unavailable: [],
    }
}

// --- the seed ---

type SeedRow = {
    company?: string
    label?: string
    status: Status
    group: Group | null
    priority: number | null
    notes?: string
    cvVariant?: CvVariant | null
    daysAgo: number
    plan?: Plan
    waiting?: boolean
    sameAsOf?: string
    /** Ready CV versions, by the profile version each was made from. */
    cvs?: number[]
    history?: [
        string,
        string | null,
        string | null,
    ][]
}

function addRow(input: SeedRow): Row | null {
    const at = new Date(Date.parse('2026-02-21T10:00:00.000Z') - input.daysAgo * 86_400_000).toISOString()
    const vacancyId = input.company && !input.waiting && !input.sameAsOf ? seededVacancy(input.company) : null
    const vacancy = vacancyId ? vacancyForPool(vacancyId) : null
    if (input.company && !input.waiting && !input.sameAsOf && !vacancy) return null
    const row: Row = {
        id: randomUUID(),
        vacancyId,
        rawId: input.waiting ? randomUUID() : null,
        label: input.label ?? (vacancy ? `${vacancy.summary.company} — ${vacancy.summary.title}` : null),
        status: 'new',
        group: input.group,
        priority: input.priority,
        notes: input.notes ?? '',
        cvVariant: input.cvVariant ?? null,
        externalRef: null,
        sameAs: input.sameAsOf
            ? (rows.find(other => companyOf(other) === companyKey(input.sameAsOf))?.id ?? null)
            : null,
        imported: null,
        revision: 1,
        createdAt: at,
        updatedAt: at,
        statusChangedAt: at,
        activityAt: at,
        history: [],
        matches: [],
        cvs: [],
    }
    event(row, 'created', null, 'new', PERSON, at)
    if (row.sameAs) event(row, 'same_as', null, row.sameAs, null, at)
    for (const [kind, from, to] of input.history ?? []) {
        event(row, kind, from, to, PERSON, at)
        row.revision += 1
    }
    row.status = input.status
    if (input.plan && row.vacancyId) finished(row, input.plan, at)
    for (const [index, profileVersion] of (input.cvs ?? []).entries())
        readyCv(row, new Date(Date.parse(at) + (index + 1) * 3_600_000).toISOString(), profileVersion)
    rows.push(row)
    return row
}

export function resetPool() {
    resetPacks()
    rows = []
    const northwind = addRow({
        company: 'Northwind Labs',
        status: 'applied',
        group: 'A',
        priority: 1,
        cvVariant: 'without_ai_only',
        notes: 'Payments, EU time zones. The form asks for a work permit.',
        cvs: [
            2,
            3,
        ],
        daysAgo: 8,
        plan: {
            coverage: [
                'closed',
                'closed',
                'closed',
                'closed',
                'partial',
            ],
            modelGroup: 'A',
            redFlags: [],
            missingSkills: [],
        },
        history: [
            [
                'status',
                'new',
                'to_apply',
            ],
            [
                'group',
                null,
                'A',
            ],
            [
                'status',
                'to_apply',
                'applied',
            ],
            [
                'notes',
                null,
                null,
            ],
        ],
    })
    if (northwind) seedPack(packContext(northwind), northwind.updatedAt)
    addRow({
        company: 'Harbor & Pine',
        status: 'new',
        group: 'D',
        priority: 3,
        cvVariant: 'without_ai_only',
        daysAgo: 6,
        plan: {
            coverage: [
                'closed',
                'partial',
                'missing',
            ],
            modelGroup: 'B',
            redFlags: [
                {
                    kind: 'office',
                    text: 'Hybrid in Berlin: two days a week in the office, and no relocation is wanted.',
                    quote: 'Hybrid, Berlin',
                    by: 'code',
                },
            ],
            missingSkills: [
                'Kafka',
            ],
        },
    })
    addRow({
        company: 'Quietloop',
        status: 'to_apply',
        group: 'B',
        priority: 1,
        cvVariant: 'with_ai_only',
        notes: 'An AI product role: lead with the assistant cases.',
        daysAgo: 5,
        plan: {
            coverage: [
                'closed',
                'partial',
                'closed',
            ],
            modelGroup: 'A',
            redFlags: [
                {
                    kind: 'check',
                    text: 'Applicants must be authorized to work in the EU: ask whether they hire from abroad.',
                    quote: 'Applicants must be authorized to work in the EU',
                    by: 'model',
                },
            ],
            missingSkills: [
                'LangChain',
            ],
        },
        history: [
            [
                'status',
                'new',
                'to_apply',
            ],
        ],
    })
    addRow({
        company: 'Aldercroft',
        status: 'new',
        group: null,
        priority: null,
        daysAgo: 4,
    })
    const larkfield = addRow({
        company: 'Larkfield',
        status: 'rejected',
        group: 'C',
        priority: 3,
        cvVariant: 'without_ai_only',
        daysAgo: 30,
        plan: {
            coverage: [
                'missing',
                'partial',
                'missing',
            ],
            modelGroup: 'C',
            redFlags: [
                {
                    kind: 'language',
                    text: 'German is asked for daily work.',
                    quote: null,
                    by: 'model',
                },
            ],
            missingSkills: [
                'Vue',
            ],
        },
        history: [
            [
                'status',
                'new',
                'applied',
            ],
            [
                'status',
                'applied',
                'rejected',
            ],
        ],
    })
    const cobalt = addRow({
        label: 'Cobalt — Staff Frontend Engineer',
        company: 'Cobalt',
        waiting: true,
        status: 'new',
        group: 'B',
        priority: 2,
        cvVariant: 'with_ai_only',
        daysAgo: 2,
    })
    addRow({
        label: 'Northwind Labs — Senior Full-Stack Engineer (reposted)',
        sameAsOf: 'Northwind Labs',
        status: 'new',
        group: 'A',
        priority: 2,
        daysAgo: 1,
    })
    // Cobalt waits for a link that could not be read; one more link waits on no application.
    const [cobaltRaw] = seedNeedsText([
        'https://jobs.example.com/cobalt/staff-frontend-engineer',
        'https://t.me/example_jobs/4821',
    ])
    if (cobalt && cobaltRaw) cobalt.rawId = cobaltRaw
    resetAgenda({
        northwind: northwind?.id,
        larkfield: larkfield?.id,
    })
}

// --- routes ---

const list = (value: string | null) =>
    (value ?? '')
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)

function listReply(query: URLSearchParams): Reply {
    const statuses = list(query.get('status'))
    const groups = list(query.get('group'))
    const fits = list(query.get('fit'))
    const q = query.get('q')?.toLowerCase()
    const found = rows.filter(row => {
        const match = summaryOfMatch(latestDone(row))
        if (statuses.length && !statuses.includes(row.status)) return false
        if (groups.length && !groups.includes(row.group ?? 'none')) return false
        if (fits.length && !fits.includes(match?.fit ?? 'none')) return false
        if (query.get('waiting') === 'true' && !(row.rawId && !row.vacancyId)) return false
        if (query.get('sameAs') === 'true' && !row.sameAs) return false
        if (q && !`${row.label} ${row.notes}`.toLowerCase().includes(q)) return false
        return true
    })
    const sort = query.get('sort') ?? 'queue'
    const order = 'ABCD'
    found.sort((a, b) =>
        sort === 'newest'
            ? b.createdAt.localeCompare(a.createdAt)
            : sort === 'status_changed'
              ? b.statusChangedAt.localeCompare(a.statusChangedAt)
              : (a.group ? order.indexOf(a.group) : 9) - (b.group ? order.indexOf(b.group) : 9)
                || (a.priority ?? 999) - (b.priority ?? 999)
                || a.createdAt.localeCompare(b.createdAt),
    )
    const limit = Number(query.get('limit') ?? 50)
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) return fail(400, 'VALIDATION_FAILED', 'limit: 1 to 200')
    const cursor = query.get('cursor')
    const start = cursor ? Number(Buffer.from(cursor, 'base64url').toString()) : 0
    const page = found.slice(start, start + limit)
    // A read of the pool moves the CVs of its rows on, as a read of each application does.
    for (const row of page) advanceCv(row)
    return {
        status: 200,
        body: {
            items: page.map(row => ({
                ...view(row),
                cv: cvSummaryOf(row),
            })),
            total: found.length,
            unavailable: [],
            nextCursor: start + limit < found.length ? Buffer.from(String(start + limit)).toString('base64url') : null,
        },
    }
}

type Body = Record<string, unknown>

const isGroup = (value: unknown): value is Group | null =>
    value === null
    || [
        'A',
        'B',
        'C',
        'D',
    ].includes(value as string)

function update(row: Row, body: Body): Reply {
    if (typeof body.baseRevision === 'number' && body.baseRevision !== row.revision)
        return fail(409, 'CONFLICT', 'The application was changed since', {
            currentRevision: row.revision,
        })
    if (body.status !== undefined && !STATUSES.includes(body.status as Status))
        return fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
            details: [
                {
                    path: 'status',
                    message: 'Invalid option',
                    code: 'invalid_value',
                },
            ],
        })
    if (body.group !== undefined && !isGroup(body.group))
        return fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
            details: [
                {
                    path: 'group',
                    message: 'Invalid option',
                    code: 'invalid_value',
                },
            ],
        })
    if (
        body.priority !== undefined
        && body.priority !== null
        && !(Number.isInteger(body.priority) && (body.priority as number) >= 1 && (body.priority as number) <= 100)
    )
        return fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
            details: [
                {
                    path: 'priority',
                    message: 'Too big: expected number to be <=100',
                    code: 'too_big',
                },
            ],
        })
    const show = (value: unknown) => (value === null || value === undefined ? null : String(value))
    let changed = false
    const change = (key: 'status' | 'group' | 'priority' | 'notes' | 'cvVariant', kind: string) => {
        const next = body[key]
        if (next === undefined || next === row[key]) return
        event(row, kind, key === 'notes' ? null : show(row[key]), key === 'notes' ? null : show(next))
        ;(row as Record<string, unknown>)[key] = next
        changed = true
        if (key === 'status') {
            row.statusChangedAt = now()
            row.activityAt = now()
        }
    }
    change('status', 'status')
    change('group', 'group')
    change('priority', 'priority')
    change('notes', 'notes')
    change('cvVariant', 'cv')
    if (changed) {
        row.revision += 1
        row.updatedAt = now()
    }
    return {
        status: 200,
        body: view(row),
    }
}

type QueueRow = Record<string, unknown> & {
    number: number
}

const GROUPS: Record<string, Group> = {
    A: 'A',
    B: 'B',
    C: 'C',
    D: 'D',
}
const SHEET_STATUSES: Record<string, Status> = {
    'Не начато': 'new',
    Отправлено: 'applied',
    Пропущено: 'skipped',
}

function importQueue(body: Body): Reply {
    const queueRows = Array.isArray(body.rows) ? (body.rows as QueueRow[]) : []
    if (queueRows.length === 0 || queueRows.some(row => !Number.isInteger(row.number)))
        return fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
            details: [
                {
                    path: 'rows',
                    message: 'Too small: expected array to have >=1 items',
                    code: 'too_small',
                },
            ],
        })
    const source = typeof body.source === 'string' ? body.source : 'queue'
    const outcomes = {
        linked: 0,
        waiting: 0,
        same_as: 0,
        no_vacancy: 0,
    }
    const items: {
        ref: string
        applicationId: string
        created: boolean
        outcome: keyof typeof outcomes
    }[] = []
    const refused: {
        number: number
        reason: string
    }[] = []
    let created = 0
    let updated = 0
    let sent = 0
    for (const queueRow of queueRows) {
        const ref = `queue:${queueRow.number}`
        const url = typeof queueRow.url === 'string' ? queueRow.url.trim() : ''
        if (url && !/^https?:\/\//.test(url))
            refused.push({
                number: queueRow.number,
                reason: 'not a link',
            })
        const linkOk = /^https?:\/\//.test(url)
        if (linkOk) sent += 1
        const vacancyId = linkOk ? vacancyByUrl(url) : null
        let row = rows.find(entry => entry.externalRef === ref)
        const isNew = !row
        if (!row) {
            const owner = vacancyId
                ? rows.find(entry => entry.vacancyId === vacancyId && !entry.externalRef)
                : undefined
            const at = now()
            row = {
                id: randomUUID(),
                vacancyId: owner ? null : vacancyId,
                rawId: linkOk && !vacancyId ? randomUUID() : null,
                label: typeof queueRow.vacancy === 'string' ? queueRow.vacancy : null,
                status: SHEET_STATUSES[String(queueRow.status ?? '')] ?? 'new',
                group: GROUPS[String(queueRow.group ?? '')] ?? null,
                priority:
                    typeof queueRow.priority === 'number'
                        ? queueRow.priority
                        : Number.isInteger(Number(queueRow.priority))
                            && queueRow.priority !== null
                            && queueRow.priority !== ''
                          ? Number(queueRow.priority)
                          : null,
                notes: typeof queueRow.notes === 'string' ? queueRow.notes : '',
                cvVariant: String(queueRow.cv ?? '').startsWith('С')
                    ? 'with_ai_only'
                    : String(queueRow.cv ?? '').startsWith('Без')
                      ? 'without_ai_only'
                      : null,
                externalRef: ref,
                sameAs: owner?.id ?? null,
                imported: null,
                revision: 1,
                createdAt: at,
                updatedAt: at,
                statusChangedAt: at,
                activityAt: at,
                history: [],
                matches: [],
                cvs: [],
            }
            event(row, 'imported', null, row.status, PERSON, at)
            if (row.sameAs) event(row, 'same_as', null, row.sameAs, null, at)
            rows.push(row)
            created += 1
        } else updated += 1
        row.imported = {
            source,
            ref,
            columns: Object.fromEntries(
                Object.entries(queueRow).map(([key, value]) => [
                    key,
                    typeof value === 'object' ? JSON.stringify(value) : (value as string | number | boolean | null),
                ]),
            ),
        }
        const outcome: keyof typeof outcomes = row.sameAs
            ? 'same_as'
            : row.vacancyId
              ? 'linked'
              : row.rawId
                ? 'waiting'
                : 'no_vacancy'
        outcomes[outcome] += 1
        items.push({
            ref,
            applicationId: row.id,
            created: isNew,
            outcome,
        })
    }
    const intake = body.intake === 'all' ? 'all' : 'new'
    return {
        status: 200,
        body: {
            intake: {
                runIds: sent
                    ? [
                          randomUUID(),
                      ]
                    : [],
                sent: intake === 'all' ? sent : Math.max(0, sent - outcomes.linked),
                kept: intake === 'all' ? 0 : outcomes.linked,
                refused,
            },
            pool: {
                created,
                updated,
                outcomes,
                items,
            },
        },
    }
}

/** The answer to a pool route of the gateway (`path` without `/api/v1`), or null when it is not one. */
export function handlePool(method: string, path: string, query: URLSearchParams, body: unknown): Reply | null {
    if (!path.startsWith('/pool')) return null
    const input = (body ?? {}) as Body
    const agenda = handleAgenda(method, path, query, input, poolAccess, needsText)
    if (agenda) return agenda
    if (method === 'GET' && path === '/pool') return listReply(query)
    if (method === 'POST' && path === '/pool') {
        const vacancyId = typeof input.vacancyId === 'string' ? input.vacancyId : ''
        const vacancy = vacancyForPool(vacancyId)
        if (!vacancy) return fail(404, 'NOT_FOUND', 'Vacancy not found')
        const existing = rows.find(row => row.vacancyId === vacancyId)
        if (existing)
            return fail(409, 'CONFLICT', 'The vacancy is in the pool already', {
                applicationId: existing.id,
            })
        const at = now()
        const row: Row = {
            id: randomUUID(),
            vacancyId,
            rawId: null,
            label: `${vacancy.summary.company} — ${vacancy.summary.title}`,
            status: (input.status as Status) ?? 'new',
            group: (input.group as Group) ?? null,
            priority: (input.priority as number) ?? null,
            notes: (input.notes as string) ?? '',
            cvVariant: (input.cvVariant as CvVariant) ?? null,
            externalRef: null,
            sameAs: null,
            imported: null,
            revision: 1,
            createdAt: at,
            updatedAt: at,
            statusChangedAt: at,
            activityAt: at,
            history: [],
            matches: [],
            cvs: [],
        }
        event(row, 'created', null, row.status, PERSON, at)
        startMatch(row)
        rows.push(row)
        return {
            status: 201,
            body: view(row),
        }
    }
    if (method === 'GET' && path === '/pool/applied-before') {
        const vacancyId = query.get('vacancyId')
        const company = vacancyId ? vacancyForPool(vacancyId)?.summary.company : query.get('company')
        if (vacancyId && company === undefined) return fail(404, 'NOT_FOUND', 'Vacancy not found')
        const key = companyKey(company)
        return {
            status: 200,
            body: {
                companyKey: key || null,
                items: appliedBefore(key).map(view),
            },
        }
    }
    if (method === 'POST' && path === '/pool/import') return importQueue(input)
    const packReply = handlePackRoute(method, path, input)
    if (packReply) return packReply
    const cvPath = /^\/pool\/([^/]+)\/(cv|cvs)(?:\/([^/]+)(\/file|\/text|\/preview\.png)?)?$/.exec(path)
    if (cvPath) {
        const row = rows.find(entry => entry.id === decodeURIComponent(cvPath[1] ?? ''))
        if (!row) return fail(404, 'NOT_FOUND', 'Application not found')
        if (cvPath[2] === 'cv' && method === 'POST') {
            if (!row.vacancyId) return fail(409, 'CONFLICT', 'The application has no vacancy yet')
            if (!latestDone(row))
                return fail(409, 'CONFLICT', 'The vacancy has no finished match', {
                    reason: 'match_missing',
                })
            const run = cvUnderWay(row) ?? startCv(row)
            return {
                status: 202,
                body: cvView(row, run),
            }
        }
        if (cvPath[2] === 'cv' && method === 'GET') {
            const ready = newestReadyCv(row)
            return ready
                ? {
                      status: 200,
                      body: cvView(row, ready),
                  }
                : fail(404, 'NOT_FOUND', 'No ready CV')
        }
        if (cvPath[2] === 'cvs' && method === 'GET' && !cvPath[3]) {
            advanceCv(row)
            return {
                status: 200,
                body: {
                    items: [
                        ...row.cvs,
                    ]
                        .reverse()
                        .map(run => cvView(row, run)),
                },
            }
        }
        const run = row.cvs.find(entry => entry.id === decodeURIComponent(cvPath[3] ?? ''))
        if (!run || method !== 'GET') return fail(404, 'NOT_FOUND', 'CV not found')
        if (!cvPath[4])
            return {
                status: 200,
                body: cvView(row, run),
            }
        if (run.status !== 'ready') return fail(404, 'NOT_FOUND', 'The CV is not ready')
        if (cvPath[4] === '/preview.png')
            return {
                status: 200,
                file: {
                    type: 'image/png',
                    disposition: 'inline',
                    bytes: pngOf(),
                },
            }
        if (cvPath[4] === '/text')
            return {
                status: 200,
                text: cvTextOf(row, run),
            }
        return {
            status: 200,
            file: {
                type: 'application/pdf',
                disposition: `attachment; filename="${fileName(row)}"`,
                bytes: pdfOf([
                    'Alex Example',
                    `${cvTitle(row)} · version ${run.version}`,
                    'Senior engineer: TypeScript, React, Node.js, PostgreSQL.',
                    'Acme Print · Rebuilt the checkout on React; conversion grew by 12%.',
                    'Acme Print · Cut page load time in half.',
                    'Botlab · Shipped answer drafting with an LLM.',
                ]),
            },
        }
    }
    const one = /^\/pool\/([^/]+)(\/match)?$/.exec(path)
    if (!one) return null
    const row = rows.find(entry => entry.id === decodeURIComponent(one[1] ?? ''))
    if (!row) return fail(404, 'NOT_FOUND', 'Application not found')
    if (method === 'GET' && !one[2]) {
        advance(row)
        advanceCv(row)
        return {
            status: 200,
            body: applicationView(row),
        }
    }
    if (method === 'PATCH' && !one[2]) return update(row, input)
    if (method === 'POST' && one[2]) {
        if (!row.vacancyId) return fail(409, 'CONFLICT', 'The application has no vacancy yet')
        const moving = underWay(row)
        if (moving)
            return {
                status: 202,
                body: matchView(moving),
            }
        return {
            status: 202,
            body: matchView(startMatch(row)),
        }
    }
    return null
}

function packContext(row: Row): PackContext {
    const vacancy = row.vacancyId ? vacancyForPool(row.vacancyId)?.summary : null
    const cv = newestReadyCv(row)
    return {
        applicationId: row.id,
        vacancyId: row.vacancyId,
        title: vacancy?.title ?? row.label ?? 'Engineer',
        company: vacancy?.company ?? 'the company',
        matchId: latestDone(row)?.id ?? null,
        cvId: cv?.id ?? null,
        cvUrl: cv ? `${CV_PUBLIC}/${row.id}/${fileName(row)}` : null,
    }
}

function handlePackRoute(method: string, path: string, body: Body): Reply | null {
    const route = /^\/pool\/([^/]+)(\/packs?(?:\/.*)?)$/.exec(path)
    if (!route) return null
    const row = rows.find(entry => entry.id === decodeURIComponent(route[1] ?? ''))
    if (!row) return fail(404, 'NOT_FOUND', 'Application not found')
    return packRoute(packContext(row), method, route[2] ?? '', body)
}

/** The pool as the agenda reaches it. */
const agendaRow = (row: Row): AgendaRow => {
    const vacancy = row.vacancyId ? vacancyForPool(row.vacancyId)?.summary : null
    const match = summaryOfMatch(latestDone(row))
    return {
        id: row.id,
        vacancyId: row.vacancyId,
        label: row.label,
        company: vacancy?.company ?? row.label?.split(' — ')[0] ?? null,
        status: row.status,
        group: row.group,
        matchGroup: (match?.group as Group | null | undefined) ?? null,
        priority: row.priority,
        fit: match?.score ?? null,
        createdAt: row.createdAt,
        statusChangedAt: row.statusChangedAt,
        activityAt: row.activityAt,
        applied: row.history
            .filter(entry => entry.kind === 'status' && entry.by === PERSON && entry.cause === null && entry.to)
            .map(entry => [
                entry.to as Status,
                entry.at,
            ]),
    }
}

const poolAccess: PoolAccess = {
    rows: () => rows.map(agendaRow),
    view: id => {
        const row = rows.find(entry => entry.id === id)
        return row ? view(row) : null
    },
    advance: (id, status) => {
        const row = rows.find(entry => entry.id === id)
        if (!row || row.status === status) return
        event(row, 'status', row.status, status, null, now(), 'interview')
        row.status = status
        row.statusChangedAt = now()
        row.activityAt = now()
        row.revision += 1
        row.updatedAt = now()
    },
    touch: id => {
        const row = rows.find(entry => entry.id === id)
        if (row) row.activityAt = now()
    },
    create: company => {
        const at = now()
        const row: Row = {
            id: randomUUID(),
            vacancyId: null,
            rawId: null,
            label: company,
            status: 'applied',
            group: null,
            priority: null,
            notes: '',
            cvVariant: null,
            externalRef: null,
            sameAs: null,
            imported: null,
            revision: 1,
            createdAt: at,
            updatedAt: at,
            statusChangedAt: at,
            activityAt: at,
            history: [],
            matches: [],
            cvs: [],
        }
        event(row, 'created', null, 'applied', null, at, 'import')
        rows.push(row)
        return row.id
    },
}

/** The links waiting for a text, each with its application (those of the pool first). */
function needsText() {
    return needsTextItems()
        .map(raw => {
            const row = rows.find(entry => entry.rawId === raw.id)
            return {
                raw,
                application: row ? view(row) : null,
            }
        })
        .sort((a, b) => Number(b.application !== null) - Number(a.application !== null))
}

/** Test hook: Northwind's interviews are over and it has been quiet for three weeks ("no answer?"). */
export function quietNorthwind() {
    quietInterviews()
    const row = rows.find(entry => companyOf(entry) === companyKey('Northwind Labs') && !entry.sameAs)
    if (row) row.activityAt = new Date(Date.now() - 21 * 86_400_000).toISOString()
}

/** Test hook: the pool is empty. */
export function clearPool() {
    resetPacks()
    rows = []
}
