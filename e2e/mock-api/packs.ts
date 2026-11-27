// The pack of an application as tailor-api-gateway serves it (tailor-api-generator): the answers to
// the vacancy's apply form and the texts. In memory, invented data (Alex Example, example.com).
//
// Rules: a new pack moves queued → writing → checking → ready on each read of the application's
// packs; Northwind Labs starts with a ready one. An edit keeps the person's text beside the made one
// (an empty text restores it); keeping an answer needs a kind of question and a non-empty answer.
import { randomUUID } from 'node:crypto'
import { pdfOf } from './files.ts'
import { type Reply } from './vacancies.ts'

type Source = 'profile' | 'facts' | 'bank' | 'generated' | 'missing' | 'file'
type FieldType = 'text' | 'textarea' | 'select' | 'multiselect' | 'boolean' | 'file' | 'other'
type TextKind = 'coverLetter' | 'emailSubject' | 'emailBody' | 'telegram' | 'linkedin'

type Answer = {
    key: string
    label: string
    type: FieldType
    required: boolean
    options?: string[]
    answer: string
    source: Source
    bankAnswerId: string | null
    questionClass: string | null
}

type PackRun = {
    id: string
    version: number
    status: 'queued' | 'writing' | 'checking' | 'ready' | 'failed'
    reads: number
    matchId: string | null
    cvId: string | null
    cvUrl: string | null
    answers: Answer[]
    texts: Record<TextKind, string>
    edits: Map<string, string>
    createdAt: string
    finishedAt: string | null
    editedAt: string | null
}

/** What the pool knows of the application when a pack is asked for. */
export type PackContext = {
    applicationId: string
    vacancyId: string | null
    title: string
    company: string
    matchId: string | null
    cvId: string | null
    cvUrl: string | null
    /** The newest pack was made by older rules than today's. */
    stale: boolean
}

const STEPS = [
    'queued',
    'writing',
    'checking',
] as const
const TEXT_KINDS: TextKind[] = [
    'coverLetter',
    'emailSubject',
    'emailBody',
    'telegram',
    'linkedin',
]
const MODEL = 'mock-model'

let packs = new Map<string, PackRun[]>()

const now = () => new Date().toISOString()
const fail = (status: number, code: string, message: string): Reply => ({
    status,
    body: {
        code,
        message,
        details: [],
    },
})

/** The form in its own order, answered the way the generator answers it. */
function answersFor(context: PackContext): Answer[] {
    const field = (
        key: string,
        label: string,
        type: FieldType,
        required: boolean,
        answer: string,
        source: Source,
        questionClass: string | null = null,
        options?: string[],
    ): Answer => ({
        key,
        label,
        type,
        required,
        answer,
        source,
        bankAnswerId: source === 'bank' ? 'source-en' : null,
        questionClass,
        ...(options
            ? {
                  options,
              }
            : {}),
    })
    return [
        field('first_name', 'First name', 'text', true, 'Alex', 'profile'),
        field('last_name', 'Last name', 'text', true, 'Example', 'profile'),
        field('email', 'Email', 'text', true, 'alex@example.com', 'profile'),
        field('resume', 'Resume', 'file', true, '', 'file'),
        field('cover_letter', 'Cover letter', 'file', false, '', 'file'),
        field('question_salary', 'What are your salary expectations?', 'text', true, '', 'missing', 'salary'),
        field(
            'question_eu',
            'Are you authorized to work in the EU?',
            'select',
            true,
            '',
            'missing',
            'work_authorization',
            [
                'Yes',
                'No',
            ],
        ),
        field(
            'question_sponsorship',
            'Will you now or in the future require sponsorship?',
            'boolean',
            true,
            'No',
            'facts',
            'work_authorization.sponsorship',
            [
                'Yes',
                'No',
            ],
        ),
        field(
            'question_why',
            `Why ${context.company}?`,
            'textarea',
            false,
            `${context.company} builds the payments product I have worked on for years: checkout, webhooks and the order service behind them.`,
            'generated',
            'motivation.company',
        ),
        field(
            'question_source',
            'How did you hear about this job?',
            'text',
            false,
            'From the company’s careers page.',
            'bank',
            'source',
        ),
        field(
            'question_privacy',
            'I have read the candidate privacy notice.',
            'select',
            true,
            '',
            'missing',
            'consent',
            [
                'Yes',
            ],
        ),
        field('question_gender', 'Gender', 'select', false, 'Decline to self-identify', 'facts', 'eeo', [
            'Male',
            'Female',
            'Decline to self-identify',
        ]),
    ]
}

function textsFor(context: PackContext): Record<TextKind, string> {
    const link = context.cvUrl ?? ''
    return {
        coverLetter: `Hello,\n\nI am applying for the ${context.title} role at ${context.company}. For the last four years I have built checkout and payment flows with TypeScript, React and Node.js: I rebuilt a checkout on React, and conversion grew by 12%.\n\nI would bring the same care for the details of payments to your team.\n\nAlex Example`,
        emailSubject: `${context.title}: TypeScript, React and payments`,
        emailBody: `Hello,\n\nI am applying for the ${context.title} role. I am Alex, a full-stack engineer with 8 years in TypeScript, React and Node.js.\n\nMy CV:\n${link}\n\nWho should I talk to about the next step?\n\nAlex Example`,
        telegram: `Hi! I saw the ${context.title} role at ${context.company}. I am Alex, 8 years with TypeScript, React and Node.js. CV: ${link}\nWho should I talk to about the next step?`,
        linkedin: `Hi, I saw the ${context.title} role at ${context.company}. 8 years with TypeScript, React and Node.js. CV: ${link}`,
    }
}

export function start(context: PackContext, at = now()): PackRun {
    const list = packs.get(context.applicationId) ?? []
    const run: PackRun = {
        id: randomUUID(),
        version: list.length + 1,
        status: 'queued',
        reads: 0,
        matchId: context.matchId,
        cvId: context.cvId,
        cvUrl: context.cvUrl,
        answers: answersFor(context),
        texts: textsFor(context),
        edits: new Map(),
        createdAt: at,
        finishedAt: null,
        editedAt: null,
    }
    list.push(run)
    packs.set(context.applicationId, list)
    return run
}

/** A read moves a pack on: queued, writing, checking, then ready. */
function advance(applicationId: string) {
    const run = packs.get(applicationId)?.find(entry => entry.status !== 'ready' && entry.status !== 'failed')
    if (!run) return
    run.reads += 1
    const step = STEPS[run.reads]
    if (step) run.status = step
    else {
        run.status = 'ready'
        run.finishedAt = now()
    }
}

function packView(context: PackContext, run: PackRun) {
    const ready = run.status === 'ready'
    const text = (kind: TextKind) => ({
        text: run.edits.get(kind) ?? run.texts[kind],
        edited: run.edits.has(kind),
    })
    return {
        id: run.id,
        applicationId: context.applicationId,
        vacancyId: context.vacancyId,
        version: run.version,
        status: run.status,
        failureCode: null,
        matchId: run.matchId,
        cvId: run.cvId,
        versions: {
            prompt: 1,
            model: MODEL,
            profile: ready ? 3 : null,
            vacancy: ready ? 2 : null,
        },
        content: ready
            ? {
                  language: 'en',
                  cvUrl: run.cvUrl,
                  texts: Object.fromEntries(
                      TEXT_KINDS.map(kind => [
                          kind,
                          text(kind),
                      ]),
                  ),
                  answers: run.answers.map(answer => ({
                      ...answer,
                      answer: run.edits.get(`answer:${answer.key}`) ?? answer.answer,
                      edited: run.edits.has(`answer:${answer.key}`),
                  })),
                  warnings: [],
              }
            : null,
        check: ready
            ? {
                  rounds: 2,
                  checked: 6,
                  flagged: [
                      {
                          target: 'answer:question_why',
                          problems: [
                              'Says "for years" where the CV has four years',
                          ],
                          outcome: 'rewritten',
                      },
                  ],
              }
            : null,
        origin: 'person',
        stale: context.stale && run === packs.get(context.applicationId)?.at(-1),
        createdAt: run.createdAt,
        finishedAt: run.finishedAt,
        editedAt: run.editedAt,
    }
}

/** Where the newest pack of an application stands, as the generator's readiness says it. */
export function packState(applicationId: string): 'ready' | 'running' | 'none' | 'failed' {
    const run = packs.get(applicationId)?.at(-1)
    if (!run) return 'none'
    return run.status === 'ready' || run.status === 'failed' ? run.status : 'running'
}

/** Seeds a ready pack for an application (Northwind Labs). */
export function seedPack(context: PackContext, at: string) {
    const run = start(context, at)
    run.status = 'ready'
    run.reads = STEPS.length
    run.finishedAt = at
}

export function resetPacks() {
    packs = new Map()
}

/** `/pool/:id/pack`, `/pool/:id/packs`, `/pool/:id/packs/:packId`, `/pool/:id/packs/:packId/answers/:key/keep`. */
export function packRoute(
    context: PackContext,
    method: string,
    rest: string,
    body: Record<string, unknown>,
): Reply | null {
    const list = packs.get(context.applicationId) ?? []
    if (rest === '/pack' && method === 'POST') {
        if (!context.vacancyId) return fail(409, 'CONFLICT', 'The application has no vacancy yet')
        const moving = list.find(entry => entry.status !== 'ready' && entry.status !== 'failed')
        return {
            status: 202,
            body: packView(context, moving ?? start(context)),
        }
    }
    if (rest === '/pack' && method === 'GET') {
        advance(context.applicationId)
        const ready = list.filter(entry => entry.status === 'ready').at(-1)
        return ready
            ? {
                  status: 200,
                  body: packView(context, ready),
              }
            : fail(404, 'NOT_FOUND', 'No ready pack')
    }
    if (rest === '/packs' && method === 'GET') {
        advance(context.applicationId)
        return {
            status: 200,
            body: {
                items: [
                    ...list,
                ]
                    .reverse()
                    .map(run => packView(context, run)),
            },
        }
    }
    const letter = /^\/packs\/([^/]+)\/cover-letter\.pdf$/.exec(rest)
    if (letter && method === 'GET') {
        const run = list.find(entry => entry.id === decodeURIComponent(letter[1] ?? ''))
        if (run?.status !== 'ready') return fail(404, 'NOT_FOUND', 'No ready pack')
        const text = run.edits.get('coverLetter') ?? run.texts.coverLetter
        return {
            status: 200,
            file: {
                type: 'application/pdf',
                disposition: 'attachment; filename="Alex-Example-Cover-Letter.pdf"',
                bytes: pdfOf(text.split('\n').filter(line => line.trim() !== '')),
            },
        }
    }
    const one = /^\/packs\/([^/]+)(?:\/answers\/([^/]+)\/keep)?$/.exec(rest)
    if (!one) return null
    const run = list.find(entry => entry.id === decodeURIComponent(one[1] ?? ''))
    if (!run) return fail(404, 'NOT_FOUND', 'Pack not found')
    if (method === 'PATCH' && !one[2]) {
        if (run.status !== 'ready') return fail(409, 'CONFLICT', 'The pack is not ready')
        const kind = body.kind
        const text = typeof body.text === 'string' ? body.text : null
        if (text === null) return fail(400, 'VALIDATION_FAILED', 'text: a string')
        let slot: string
        if (kind === 'answer') {
            const key = typeof body.key === 'string' ? body.key : ''
            if (!run.answers.some(answer => answer.key === key)) return fail(404, 'NOT_FOUND', 'No such answer')
            slot = `answer:${key}`
        } else if (TEXT_KINDS.includes(kind as TextKind)) slot = kind as TextKind
        else return fail(400, 'VALIDATION_FAILED', 'kind: a text kind or answer')
        if (text.trim() === '') run.edits.delete(slot)
        else run.edits.set(slot, text)
        run.editedAt = now()
        return {
            status: 200,
            body: packView(context, run),
        }
    }
    if (method === 'POST' && one[2]) {
        const key = decodeURIComponent(one[2])
        const answer = run.answers.find(entry => entry.key === key)
        if (!answer) return fail(404, 'NOT_FOUND', 'No such answer')
        const text = run.edits.get(`answer:${key}`) ?? answer.answer
        if (!text.trim()) return fail(409, 'CONFLICT', 'An empty answer is not kept')
        const questionClass = typeof body.questionClass === 'string' ? body.questionClass : answer.questionClass
        if (!questionClass) return fail(400, 'VALIDATION_FAILED', 'questionClass: the kind of question')
        return {
            status: 200,
            body: {
                id: `${questionClass.replace(/\./g, '-')}-en`,
                version: 4,
                updatedAt: now(),
            },
        }
    }
    return null
}
