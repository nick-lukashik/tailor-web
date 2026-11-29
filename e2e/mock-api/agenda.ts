// The agenda of the pool as tailor-api-gateway serves it (tailor-api-tracker): the day, the funnel,
// interviews, mail tasks, links waiting for a text, the settings, the import of the other sheets.
// In memory, invented data; days and weeks in the settings' zone, weeks from Monday.
//
// Rules: an interview (added, or its stage or result changed) moves its application on when it is
// behind; "no answer?" is an application at applied … final, quiet for `followUpDays`, with no
// interview from today on; the day lists new / to-apply rows with a vacancy and a group, A first,
// each group within its daily limit after today's applications.
import { randomUUID } from 'node:crypto'
import { type Reply } from './vacancies.ts'

type Status = 'new' | 'to_apply' | 'applied' | 'hr' | 'tech' | 'final' | 'offer' | 'rejected' | 'ghosted' | 'skipped'
type Stage = 'hr' | 'tech' | 'live_coding' | 'test_task' | 'final' | 'offer'
type Result = 'waiting' | 'passed' | 'rejected' | 'ghosted' | 'cancelled'
type Figures = Record<'applied' | 'hr' | 'tech' | 'passed' | 'offers', number>
type Conversion = 'appliedToHr' | 'hrToTech' | 'techPassed'

/** What the agenda needs to know of an application of the pool. */
export type AgendaRow = {
    id: string
    vacancyId: string | null
    label: string | null
    company: string | null
    status: Status
    group: 'A' | 'B' | 'C' | 'D' | null
    matchGroup: 'A' | 'B' | 'C' | 'D' | null
    priority: number | null
    fit: number | null
    createdAt: string
    statusChangedAt: string
    activityAt: string
    /** Status changes the person made: `[to, at]`. */
    applied: [
        Status,
        string,
    ][]
}

/** The pool, as the agenda reaches it. */
export type PoolAccess = {
    rows: () => AgendaRow[]
    view: (id: string) => Record<string, unknown> | null
    /** Moves an application on (`cause: interview`), as the tracker does. */
    advance: (id: string, status: Status) => void
    touch: (id: string) => void
    /** A company of a sheet with no application: one with no vacancy, labelled by the company. */
    create: (company: string) => string
}

type InterviewRun = {
    id: string
    applicationId: string
    day: string
    time: string | null
    endTime: string | null
    timeZone: string
    stage: Stage
    result: Result | null
    issues: string
    reason: string
    next: string
    externalRef: string | null
    revision: number
    createdAt: string
    updatedAt: string
}

type TaskRun = {
    id: string
    applicationId: string | null
    company: string | null
    kind: 'live_process' | 'test' | 'ai_interview' | 'video_interview' | 'form' | 'homework' | 'caution' | 'other'
    ask: string
    todo: string
    status: 'todo' | 'done' | 'skipped'
    receivedOn: string | null
    dueOn: string | null
    link: string | null
    externalRef: string | null
    revision: number
    createdAt: string
    updatedAt: string
}

type Record_ = {
    label: string
    from: string
    to: string
    estimate: boolean
    figures: Partial<Record<keyof Figures, number | null>>
}

const STAGES: Stage[] = [
    'hr',
    'tech',
    'live_coding',
    'test_task',
    'final',
    'offer',
]
const RESULTS: Result[] = [
    'waiting',
    'passed',
    'rejected',
    'ghosted',
    'cancelled',
]
const TASK_KINDS: TaskRun['kind'][] = [
    'live_process',
    'test',
    'ai_interview',
    'video_interview',
    'form',
    'homework',
    'caution',
    'other',
]
const ORDER: Status[] = [
    'new',
    'to_apply',
    'applied',
    'hr',
    'tech',
    'final',
    'offer',
]
const LIVE: Status[] = [
    'applied',
    'hr',
    'tech',
    'final',
]

const defaults = () => ({
    timeZone: 'Europe/Berlin',
    followUpDays: 10,
    goals: {
        appliedToHr: 0.08,
        hrToTech: 0.5,
        techPassed: 0.5,
    },
    dailyLimits: {
        C: 2,
        D: 0,
    } as Record<string, number>,
    weekdayTotal: null as number | null,
    weekendTotal: 10 as number | null,
    revision: 1,
})

let settings = defaults()
let interviews: InterviewRun[] = []
let tasks: TaskRun[] = []
let records: Record_[] = []

const now = () => new Date().toISOString()
const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): Reply => ({
    status,
    body: {
        code,
        message,
        details: [],
        ...extra,
    },
})
const invalid = (path: string, message: string): Reply => ({
    status: 400,
    body: {
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed',
        details: [
            {
                path,
                message,
                code: 'custom',
            },
        ],
    },
})

// --- days in a zone ---

/** `YYYY-MM-DD` of an instant in a zone. */
export function dayIn(at: Date | string, timeZone = settings.timeZone) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date(at))
}

const addDays = (day: string, days: number) => {
    const date = new Date(`${day}T12:00:00Z`)
    date.setUTCDate(date.getUTCDate() + days)
    return date.toISOString().slice(0, 10)
}

/** Monday of the week of a day. */
const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7))

/** The instant of a wall-clock time on a day in a zone. */
function instant(day: string, time: string, timeZone: string) {
    const [hour, minute] = time.split(':').map(Number)
    const guess = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), hour, minute)
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        })
            .formatToParts(new Date(guess))
            .map(part => [
                part.type,
                part.value,
            ]),
    )
    const shown = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
    )
    return new Date(guess - (shown - guess)).toISOString()
}

// --- views ---

function interviewView(run: InterviewRun) {
    return {
        id: run.id,
        applicationId: run.applicationId,
        day: run.day,
        startsAt: run.time ? instant(run.day, run.time, run.timeZone) : null,
        endsAt: run.endTime ? instant(run.day, run.endTime, run.timeZone) : null,
        timeZone: run.timeZone,
        stage: run.stage,
        result: run.result,
        issues: run.issues,
        reason: run.reason,
        next: run.next,
        externalRef: run.externalRef,
        revision: run.revision,
        createdAt: run.createdAt,
        updatedAt: run.updatedAt,
    }
}

function taskView(run: TaskRun) {
    return {
        id: run.id,
        applicationId: run.applicationId,
        company: run.company,
        kind: run.kind,
        ask: run.ask,
        todo: run.todo,
        status: run.status,
        receivedOn: run.receivedOn,
        dueOn: run.dueOn,
        link: run.link,
        externalRef: run.externalRef,
        revision: run.revision,
        createdAt: run.createdAt,
        updatedAt: run.updatedAt,
    }
}

const byTime = (a: InterviewRun, b: InterviewRun) =>
    (a.time ? instant(a.day, a.time, a.timeZone) : `${a.day}T99`).localeCompare(
        b.time ? instant(b.day, b.time, b.timeZone) : `${b.day}T99`,
    )

/** An application's interviews and tasks, for its detail. */
export function recordsOf(applicationId: string) {
    return {
        interviews: interviews
            .filter(run => run.applicationId === applicationId)
            .sort(byTime)
            .map(interviewView),
        tasks: tasks.filter(run => run.applicationId === applicationId).map(taskView),
    }
}

// --- rules ---

const statusOf = (stage: Stage): Status =>
    stage === 'hr' ? 'hr' : stage === 'final' ? 'final' : stage === 'offer' ? 'offer' : 'tech'

/** Moves the application on when the interview is ahead of it, as the tracker does. */
function moveOn(pool: PoolAccess, run: InterviewRun) {
    const row = pool.rows().find(entry => entry.id === run.applicationId)
    if (!row) return
    if (run.result === 'rejected' || run.result === 'ghosted') {
        if (LIVE.includes(row.status) || row.status === 'new' || row.status === 'to_apply')
            pool.advance(row.id, run.result)
        return
    }
    const next = statusOf(run.stage)
    if (ORDER.indexOf(row.status) >= 0 && ORDER.indexOf(row.status) < ORDER.indexOf(next)) pool.advance(row.id, next)
    pool.touch(row.id)
}

function conversions(figures: Figures) {
    const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null)
    return {
        appliedToHr: ratio(figures.hr, figures.applied),
        hrToTech: ratio(figures.tech, figures.hr),
        techPassed: ratio(figures.passed, figures.tech),
    }
}

const below = (values: Record<Conversion, number | null>) =>
    (Object.keys(values) as Conversion[]).filter(key => {
        const value = values[key]
        return value !== null && value < settings.goals[key]
    })

function counted(pool: PoolAccess, from: string, to: string): Figures {
    const inside = (at: string) => {
        const day = dayIn(at)
        return day >= from && day <= to
    }
    const figures: Figures = {
        applied: 0,
        hr: 0,
        tech: 0,
        passed: 0,
        offers: 0,
    }
    for (const row of pool.rows())
        if (row.applied.some(([to, at]) => ORDER.indexOf(to) >= ORDER.indexOf('applied') && inside(at)))
            figures.applied += 1
    for (const run of interviews) {
        if (run.day < from || run.day > to) continue
        figures.hr += 1
        if (run.stage !== 'hr') figures.tech += 1
        if ((run.stage !== 'hr' && run.result === 'passed') || run.stage === 'final') figures.passed += 1
        if (run.stage === 'offer') figures.offers += 1
    }
    return figures
}

function funnel(pool: PoolAccess) {
    const today = dayIn(new Date())
    // Six weeks up to this one, as the tracker counts them.
    const first = addDays(mondayOf(today), -35)
    const weeks = Array.from(
        {
            length: 6,
        },
        (_, index) => {
            const start = addDays(first, index * 7)
            const end = addDays(start, 6)
            const count = counted(pool, start, end)
            const record = records.find(entry => !entry.estimate && entry.from >= start && entry.to <= end)
            const recorded = record
                ? {
                      applied: record.figures.applied ?? null,
                      hr: record.figures.hr ?? null,
                      tech: record.figures.tech ?? null,
                      passed: record.figures.passed ?? null,
                      offers: record.figures.offers ?? null,
                  }
                : null
            const figures = Object.fromEntries(
                (Object.keys(count) as (keyof Figures)[]).map(key => [
                    key,
                    recorded?.[key] ?? count[key],
                ]),
            ) as Figures
            const rates = conversions(figures)
            return {
                start,
                end,
                counted: count,
                recorded,
                recordLabels: record
                    ? [
                          record.label,
                      ]
                    : [],
                figures,
                conversions: rates,
                belowGoal: below(rates),
            }
        },
    )
    const total = weeks.reduce(
        (sum, week) => {
            for (const key of Object.keys(sum) as (keyof Figures)[]) sum[key] += week.figures[key]
            return sum
        },
        {
            applied: 0,
            hr: 0,
            tech: 0,
            passed: 0,
            offers: 0,
        } as Figures,
    )
    const totalRates = conversions(total)
    return {
        timeZone: settings.timeZone,
        goals: settings.goals,
        weeks,
        total: {
            from: weeks[0]?.start ?? today,
            to: weeks.at(-1)?.end ?? today,
            figures: total,
            conversions: totalRates,
            belowGoal: below(totalRates),
        },
        periods: records
            .filter(entry => entry.estimate)
            .map(entry => {
                const figures = {
                    applied: entry.figures.applied ?? 0,
                    hr: entry.figures.hr ?? 0,
                    tech: entry.figures.tech ?? 0,
                    passed: entry.figures.passed ?? 0,
                    offers: entry.figures.offers ?? 0,
                }
                const rates = conversions(figures)
                return {
                    label: entry.label,
                    from: entry.from,
                    to: entry.to,
                    estimate: true,
                    figures,
                    conversions: rates,
                    belowGoal: below(rates),
                }
            }),
    }
}

function today(pool: PoolAccess, limit: number) {
    const day = dayIn(new Date())
    const weekend = [
        0,
        6,
    ].includes(new Date(`${day}T12:00:00Z`).getUTCDay())
    const rows = pool.rows()
    const appliedToday: Record<string, number> = {
        A: 0,
        B: 0,
        C: 0,
        D: 0,
    }
    // Every application sent today counts towards the day; one without a group towards no group.
    let appliedAll = 0
    for (const row of rows)
        for (const [to, at] of row.applied)
            if (to === 'applied' && dayIn(at) === day) {
                appliedAll += 1
                const group = row.group ?? row.matchGroup
                if (group) appliedToday[group] = (appliedToday[group] ?? 0) + 1
            }
    const left: Record<string, number | null> = Object.fromEntries(
        [
            'A',
            'B',
            'C',
            'D',
        ].map(group => {
            const cap = settings.dailyLimits[group]
            return [
                group,
                cap === undefined ? null : Math.max(0, cap - (appliedToday[group] ?? 0)),
            ]
        }),
    )
    const cap = weekend ? settings.weekendTotal : settings.weekdayTotal
    const dayLeft = cap === null ? null : Math.max(0, cap - appliedAll)
    const open = rows.filter(row => (row.status === 'new' || row.status === 'to_apply') && row.vacancyId)
    const grouped = open.filter(row => row.group ?? row.matchGroup)
    const order = 'ABCD'
    grouped.sort(
        (a, b) =>
            order.indexOf((a.group ?? a.matchGroup) as string) - order.indexOf((b.group ?? b.matchGroup) as string)
            || (a.priority ?? 999) - (b.priority ?? 999)
            || (b.fit ?? 0) - (a.fit ?? 0)
            || a.createdAt.localeCompare(b.createdAt),
    )
    const taken: Record<string, number> = {}
    const items: string[] = []
    let overLimit = 0
    for (const row of grouped) {
        const group = (row.group ?? row.matchGroup) as string
        const room = left[group]
        if (room !== null && room !== undefined && (taken[group] ?? 0) >= room) {
            overLimit += 1
            continue
        }
        if (dayLeft !== null && items.length >= dayLeft) {
            overLimit += 1
            continue
        }
        taken[group] = (taken[group] ?? 0) + 1
        items.push(row.id)
    }
    const upcoming = new Set(interviews.filter(run => run.day >= day).map(run => run.applicationId))
    const quietSince = Date.now() - settings.followUpDays * 86_400_000
    const followUps = rows
        .filter(row => LIVE.includes(row.status) && Date.parse(row.activityAt) < quietSince && !upcoming.has(row.id))
        .map(row => ({
            ...pool.view(row.id),
            silentDays: Math.floor((Date.now() - Date.parse(row.activityAt)) / 86_400_000),
        }))
    const withApplication = (run: InterviewRun) => ({
        ...interviewView(run),
        application: pool.view(run.applicationId),
    })
    return {
        day,
        timeZone: settings.timeZone,
        apply: {
            items: items.slice(0, limit).map(id => pool.view(id)),
            appliedToday,
            appliedTodayTotal: appliedAll,
            left,
            dayLeft,
            overLimit,
            more: Math.max(0, items.length - limit),
            untriaged: open.length - grouped.length,
        },
        followUps,
        interviews: {
            today: interviews
                .filter(run => run.day === day)
                .sort(byTime)
                .map(withApplication),
            tomorrow: interviews
                .filter(run => run.day === addDays(day, 1))
                .sort(byTime)
                .map(withApplication),
        },
        tasks: tasks
            .filter(run => run.status === 'todo')
            .sort((a, b) => (a.receivedOn ?? '').localeCompare(b.receivedOn ?? ''))
            .map(run => ({
                ...taskView(run),
                application: run.applicationId ? pool.view(run.applicationId) : null,
            })),
        needsText: null as number | null,
        unavailable: [],
    }
}

// --- input ---

const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

function interviewInput(body: Record<string, unknown>, partial: boolean): Partial<InterviewRun> | Reply {
    const out: Partial<InterviewRun> = {}
    if (body.day !== undefined || !partial) {
        if (typeof body.day !== 'string' || !DAY.test(body.day)) return invalid('day', 'Invalid ISO date')
        out.day = body.day
    }
    if (body.stage !== undefined || !partial) {
        if (!STAGES.includes(body.stage as Stage)) return invalid('stage', 'Invalid option')
        out.stage = body.stage as Stage
    }
    for (const key of [
        'time',
        'endTime',
    ] as const)
        if (body[key] !== undefined) {
            if (body[key] !== null && !(typeof body[key] === 'string' && TIME.test(body[key] as string)))
                return invalid(key, 'Invalid string: must match pattern')
            out[key] = (body[key] as string | null) ?? null
        }
    if (body.result !== undefined) {
        if (body.result !== null && !RESULTS.includes(body.result as Result)) return invalid('result', 'Invalid option')
        out.result = body.result as Result | null
    }
    if (typeof body.timeZone === 'string') out.timeZone = body.timeZone
    for (const key of [
        'issues',
        'reason',
        'next',
    ] as const)
        if (typeof body[key] === 'string') out[key] = body[key] as string
    return out
}

function taskInput(body: Record<string, unknown>, pool: PoolAccess, partial: boolean): Partial<TaskRun> | Reply {
    const out: Partial<TaskRun> = {}
    if (body.ask !== undefined || !partial) {
        if (typeof body.ask !== 'string' || body.ask.trim() === '')
            return invalid('ask', 'Too small: expected string to have >=1 characters')
        out.ask = body.ask.trim()
    }
    if (body.kind !== undefined) {
        if (!TASK_KINDS.includes(body.kind as TaskRun['kind'])) return invalid('kind', 'Invalid option')
        out.kind = body.kind as TaskRun['kind']
    }
    if (body.status !== undefined) {
        if (
            ![
                'todo',
                'done',
                'skipped',
            ].includes(body.status as string)
        )
            return invalid('status', 'Invalid option')
        out.status = body.status as TaskRun['status']
    }
    if (body.applicationId !== undefined) {
        if (body.applicationId !== null && !pool.rows().some(row => row.id === body.applicationId))
            return fail(404, 'NOT_FOUND', 'Application not found')
        out.applicationId = body.applicationId as string | null
    }
    for (const key of [
        'receivedOn',
        'dueOn',
    ] as const)
        if (body[key] !== undefined) {
            if (body[key] !== null && !(typeof body[key] === 'string' && DAY.test(body[key] as string)))
                return invalid(key, 'Invalid ISO date')
            out[key] = (body[key] as string | null) ?? null
        }
    if (body.link !== undefined) {
        if (body.link !== null && !(typeof body.link === 'string' && /^https?:\/\/\S+$/.test(body.link)))
            return invalid('link', 'Invalid URL')
        out.link = (body.link as string | null) ?? null
    }
    if (body.company !== undefined) out.company = (body.company as string | null) || null
    if (typeof body.todo === 'string') out.todo = body.todo
    return out
}

const isReply = (value: unknown): value is Reply =>
    typeof value === 'object' && value !== null && 'status' in value && 'body' in value

// --- seed and hooks ---

export function resetAgenda(seed: { northwind?: string; larkfield?: string } = {}) {
    settings = defaults()
    interviews = []
    tasks = []
    const day = dayIn(new Date())
    const at = now()
    records = [
        {
            label: 'Sep–Nov (estimate)',
            from: `${day.slice(0, 4)}-09-01`,
            to: `${day.slice(0, 4)}-11-30`,
            estimate: true,
            figures: {
                applied: 400,
                hr: 30,
                tech: 10,
                passed: 4,
                offers: 0,
            },
        },
        {
            label: 'Week of the sheet',
            from: addDays(mondayOf(day), -14),
            to: addDays(mondayOf(day), -10),
            estimate: false,
            figures: {
                applied: 10,
                hr: null,
                tech: null,
                passed: null,
                offers: null,
            },
        },
    ]
    if (seed.northwind) {
        interviews.push(
            {
                id: randomUUID(),
                applicationId: seed.northwind,
                day,
                time: '16:00',
                endTime: '16:45',
                timeZone: settings.timeZone,
                stage: 'hr',
                result: 'waiting',
                issues: '',
                reason: '',
                next: 'Recruiter call on Google Meet; the link is in the mail.',
                externalRef: null,
                revision: 1,
                createdAt: at,
                updatedAt: at,
            },
            {
                id: randomUUID(),
                applicationId: seed.northwind,
                day: addDays(day, 1),
                time: '11:00',
                endTime: '12:00',
                timeZone: settings.timeZone,
                stage: 'tech',
                result: null,
                issues: '',
                reason: '',
                next: '',
                externalRef: null,
                revision: 1,
                createdAt: at,
                updatedAt: at,
            },
        )
        tasks.push({
            id: randomUUID(),
            applicationId: seed.northwind,
            company: null,
            kind: 'test',
            ask: 'A take-home test: payments webhook service',
            todo: 'Send the repository link by Friday.',
            status: 'todo',
            receivedOn: addDays(day, -2),
            dueOn: addDays(day, 3),
            link: 'https://mail.example.com/messages/northwind-test',
            externalRef: null,
            revision: 1,
            createdAt: at,
            updatedAt: at,
        })
    }
    if (seed.larkfield)
        interviews.push({
            id: randomUUID(),
            applicationId: seed.larkfield,
            day: addDays(day, -12),
            time: '14:00',
            endTime: '15:00',
            timeZone: settings.timeZone,
            stage: 'tech',
            result: 'rejected',
            issues: 'System design: sharding the orders table',
            reason: 'They wanted more Kafka.',
            next: '',
            externalRef: null,
            revision: 1,
            createdAt: at,
            updatedAt: at,
        })
    tasks.push(
        {
            id: randomUUID(),
            applicationId: null,
            company: 'Brightwave',
            kind: 'video_interview',
            ask: 'A recorded video interview, three questions',
            todo: '',
            status: 'todo',
            receivedOn: addDays(day, -5),
            dueOn: null,
            link: null,
            externalRef: null,
            revision: 1,
            createdAt: at,
            updatedAt: at,
        },
        {
            id: randomUUID(),
            applicationId: null,
            company: 'Fjordline',
            kind: 'form',
            ask: 'Fill the candidate form',
            todo: 'Done on the portal.',
            status: 'done',
            receivedOn: addDays(day, -9),
            dueOn: null,
            link: null,
            externalRef: null,
            revision: 2,
            createdAt: at,
            updatedAt: at,
        },
    )
}

/** Test hook: the interviews are over and the application has been quiet for two weeks. */
export function quietInterviews() {
    const day = dayIn(new Date())
    for (const run of interviews) if (run.day >= day) run.day = addDays(day, -20)
}

// --- routes ---

export function handleAgenda(
    method: string,
    path: string,
    query: URLSearchParams,
    body: unknown,
    pool: PoolAccess,
    needsText: () => {
        raw: Record<string, unknown>
        application: Record<string, unknown> | null
    }[],
): Reply | null {
    const input = (body ?? {}) as Record<string, unknown>
    if (method === 'GET' && path === '/pool/today') {
        const view = today(pool, Number(query.get('limit') ?? 20))
        view.needsText = needsText().length
        return {
            status: 200,
            body: view,
        }
    }
    if (method === 'GET' && path === '/pool/funnel')
        return {
            status: 200,
            body: funnel(pool),
        }
    if (method === 'GET' && path === '/pool/needs-text')
        return {
            status: 200,
            body: {
                items: needsText(),
            },
        }
    if (path === '/pool/settings') {
        if (method === 'GET')
            return {
                status: 200,
                body: settings,
            }
        if (method === 'PATCH') {
            if (
                input.followUpDays !== undefined
                && !(
                    Number.isInteger(input.followUpDays)
                    && (input.followUpDays as number) >= 1
                    && (input.followUpDays as number) <= 90
                )
            )
                return invalid('followUpDays', 'Too big: expected number to be <=90')
            const goals = (input.goals ?? {}) as Record<string, unknown>
            for (const [key, value] of Object.entries(goals))
                if (typeof value !== 'number' || value < 0 || value > 1)
                    return invalid(`goals.${key}`, 'Too big: expected number to be <=1')
            const limits = (input.dailyLimits ?? {}) as Record<string, unknown>
            for (const [key, value] of Object.entries(limits))
                if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 100)
                    return invalid(`dailyLimits.${key}`, 'Too big: expected number to be <=100')
            settings = {
                ...settings,
                ...(typeof input.timeZone === 'string'
                    ? {
                          timeZone: input.timeZone,
                      }
                    : {}),
                ...(input.followUpDays !== undefined
                    ? {
                          followUpDays: input.followUpDays as number,
                      }
                    : {}),
                goals: {
                    ...settings.goals,
                    ...(goals as Partial<typeof settings.goals>),
                },
                dailyLimits:
                    input.dailyLimits !== undefined
                        ? (input.dailyLimits as Record<string, number>)
                        : settings.dailyLimits,
                weekdayTotal:
                    input.weekdayTotal !== undefined ? (input.weekdayTotal as number | null) : settings.weekdayTotal,
                weekendTotal:
                    input.weekendTotal !== undefined ? (input.weekendTotal as number | null) : settings.weekendTotal,
                revision: settings.revision + 1,
            }
            return {
                status: 200,
                body: settings,
            }
        }
    }
    if (method === 'GET' && path === '/pool/interviews') {
        const from = query.get('from')
        const to = query.get('to')
        const applicationId = query.get('applicationId')
        return {
            status: 200,
            body: {
                items: interviews
                    .filter(
                        run =>
                            (!from || run.day >= from)
                            && (!to || run.day <= to)
                            && (!applicationId || run.applicationId === applicationId),
                    )
                    .sort(byTime)
                    .map(run => ({
                        ...interviewView(run),
                        application: pool.view(run.applicationId),
                    })),
            },
        }
    }
    const oneInterview = /^\/pool\/interviews\/([^/]+)$/.exec(path)
    if (method === 'PATCH' && oneInterview) {
        const run = interviews.find(entry => entry.id === decodeURIComponent(oneInterview[1] ?? ''))
        if (!run) return fail(404, 'NOT_FOUND', 'Interview not found')
        if (typeof input.baseRevision === 'number' && input.baseRevision !== run.revision)
            return fail(409, 'CONFLICT', 'The interview was changed since', {
                currentRevision: run.revision,
            })
        const change = interviewInput(input, true)
        if (isReply(change)) return change
        const moved =
            (change.stage && change.stage !== run.stage)
            || (change.result !== undefined && change.result !== run.result)
        Object.assign(run, change, {
            revision: run.revision + 1,
            updatedAt: now(),
        })
        if (moved) moveOn(pool, run)
        return {
            status: 200,
            body: interviewView(run),
        }
    }
    const addInterview = /^\/pool\/([^/]+)\/interviews$/.exec(path)
    if (method === 'POST' && addInterview) {
        const applicationId = decodeURIComponent(addInterview[1] ?? '')
        if (!pool.rows().some(row => row.id === applicationId)) return fail(404, 'NOT_FOUND', 'Application not found')
        const change = interviewInput(input, false)
        if (isReply(change)) return change
        const at = now()
        const run: InterviewRun = {
            id: randomUUID(),
            applicationId,
            day: change.day as string,
            time: change.time ?? null,
            endTime: change.endTime ?? null,
            timeZone: change.timeZone ?? settings.timeZone,
            stage: change.stage as Stage,
            result: change.result ?? null,
            issues: change.issues ?? '',
            reason: change.reason ?? '',
            next: change.next ?? '',
            externalRef: null,
            revision: 1,
            createdAt: at,
            updatedAt: at,
        }
        interviews.push(run)
        moveOn(pool, run)
        return {
            status: 201,
            body: interviewView(run),
        }
    }
    if (path === '/pool/tasks' && method === 'GET') {
        const statuses = (query.get('status') ?? '').split(',').filter(Boolean)
        const applicationId = query.get('applicationId')
        const standalone = query.get('standalone') === 'true'
        return {
            status: 200,
            body: {
                items: tasks
                    .filter(
                        run =>
                            (!statuses.length || statuses.includes(run.status))
                            && (!applicationId || run.applicationId === applicationId)
                            && (!standalone || run.applicationId === null),
                    )
                    .sort((a, b) => (a.receivedOn ?? '').localeCompare(b.receivedOn ?? ''))
                    .map(run => ({
                        ...taskView(run),
                        application: run.applicationId ? pool.view(run.applicationId) : null,
                    })),
            },
        }
    }
    if (path === '/pool/tasks' && method === 'POST') {
        const change = taskInput(input, pool, false)
        if (isReply(change)) return change
        const at = now()
        const run: TaskRun = {
            id: randomUUID(),
            applicationId: change.applicationId ?? null,
            company: change.company ?? null,
            kind: change.kind ?? 'other',
            ask: change.ask as string,
            todo: change.todo ?? '',
            status: change.status ?? 'todo',
            receivedOn: change.receivedOn ?? null,
            dueOn: change.dueOn ?? null,
            link: change.link ?? null,
            externalRef: null,
            revision: 1,
            createdAt: at,
            updatedAt: at,
        }
        tasks.push(run)
        if (run.applicationId) pool.touch(run.applicationId)
        return {
            status: 201,
            body: taskView(run),
        }
    }
    const oneTask = /^\/pool\/tasks\/([^/]+)$/.exec(path)
    if (method === 'PATCH' && oneTask) {
        const run = tasks.find(entry => entry.id === decodeURIComponent(oneTask[1] ?? ''))
        if (!run) return fail(404, 'NOT_FOUND', 'Task not found')
        if (typeof input.baseRevision === 'number' && input.baseRevision !== run.revision)
            return fail(409, 'CONFLICT', 'The task was changed since', {
                currentRevision: run.revision,
            })
        const change = taskInput(input, pool, true)
        if (isReply(change)) return change
        Object.assign(run, change, {
            revision: run.revision + 1,
            updatedAt: now(),
        })
        return {
            status: 200,
            body: taskView(run),
        }
    }
    const followUp = /^\/pool\/([^/]+)\/follow-up$/.exec(path)
    if (method === 'POST' && followUp) {
        const id = decodeURIComponent(followUp[1] ?? '')
        if (!pool.rows().some(row => row.id === id)) return fail(404, 'NOT_FOUND', 'Application not found')
        pool.touch(id)
        return {
            status: 200,
            body: pool.view(id),
        }
    }
    if (method === 'POST' && path === '/pool/import/sheets') return importSheets(input, pool)
    return null
}

function importSheets(input: Record<string, unknown>, pool: PoolAccess): Reply {
    const counts = () => ({
        created: 0,
        updated: 0,
        kept: 0,
        total: 0,
        refused: 0,
    })
    const result = {
        funnel: counts(),
        interviews: counts(),
        tasks: counts(),
        applicationsCreated: 0,
        tasksLinked: 0,
        statusesMoved: 0,
        problems: [] as {
            sheet: 'funnel' | 'interviews' | 'tasks'
            row: number | null
            problem: string
        }[],
    }
    const funnelSheet = (input.funnel ?? {}) as {
        goals?: Partial<typeof settings.goals>
        rows?: Record<string, unknown>[]
    }
    if (funnelSheet.goals)
        settings.goals = {
            ...settings.goals,
            ...funnelSheet.goals,
        }
    const number = (value: unknown) => (typeof value === 'number' ? value : null)
    for (const row of funnelSheet.rows ?? []) {
        result.funnel.total += 1
        const week = String(row.week ?? '')
        if (/итого|total/i.test(week)) continue
        const estimate = /оценка|estimate/i.test(week)
        const figures = {
            applied: number(row.applied),
            hr: number(row.hr),
            tech: number(row.tech),
            passed: number(row.passed),
            offers: number(row.offers),
        }
        const found = records.find(entry => entry.label === week)
        if (found) {
            found.figures = figures
            result.funnel.updated += 1
        } else if (estimate || /\d/.test(week)) {
            records.push({
                label: week,
                from: `${dayIn(new Date()).slice(0, 4)}-09-01`,
                to: `${dayIn(new Date()).slice(0, 4)}-11-30`,
                estimate,
                figures,
            })
            result.funnel.created += 1
        } else {
            result.funnel.refused += 1
            result.problems.push({
                sheet: 'funnel',
                row: number(row.row),
                problem: `A period it cannot read: ${week}`,
            })
        }
    }
    const find = (company: string) =>
        pool.rows().find(row => (row.company ?? row.label ?? '').toLowerCase().includes(company.toLowerCase()))
    for (const row of (input.interviews ?? []) as Record<string, unknown>[]) {
        result.interviews.total += 1
        const company =
            String(row.company ?? '')
                .split('—')[0]
                ?.trim() ?? ''
        const stage =
            STAGES.find(value =>
                String(row.stage ?? '')
                    .toLowerCase()
                    .includes(value),
            ) ?? (/hr/i.test(String(row.stage)) ? 'hr' : null)
        if (!company || !stage || typeof row.date !== 'string') {
            result.interviews.refused += 1
            result.problems.push({
                sheet: 'interviews',
                row: number(row.row),
                problem: `A stage it cannot read: ${String(row.stage ?? '')}`,
            })
            continue
        }
        let application = find(company)?.id
        if (!application) {
            application = pool.create(company)
            result.applicationsCreated += 1
        }
        if (interviews.some(run => run.applicationId === application && run.day === row.date && run.stage === stage)) {
            result.interviews.kept += 1
            continue
        }
        const at = now()
        const run: InterviewRun = {
            id: randomUUID(),
            applicationId: application,
            day: row.date,
            time: typeof row.time === 'string' ? row.time : null,
            endTime: typeof row.endTime === 'string' ? row.endTime : null,
            timeZone: typeof input.timeZone === 'string' ? input.timeZone : settings.timeZone,
            stage,
            result: null,
            issues: String(row.issues ?? ''),
            reason: String(row.reason ?? ''),
            next: String(row.next ?? ''),
            externalRef: `sheets:interviews:${number(row.row) ?? ''}`,
            revision: 1,
            createdAt: at,
            updatedAt: at,
        }
        interviews.push(run)
        const before = pool.rows().find(entry => entry.id === application)?.status
        moveOn(pool, run)
        if (pool.rows().find(entry => entry.id === application)?.status !== before) result.statusesMoved += 1
        result.interviews.created += 1
    }
    for (const row of (input.tasks ?? []) as Record<string, unknown>[]) {
        result.tasks.total += 1
        const company = String(row.company ?? '')
        const ask = String(row.ask ?? '')
        if (tasks.some(run => run.company === company && run.ask === ask)) {
            result.tasks.kept += 1
            continue
        }
        const applied = pool
            .rows()
            .filter(
                entry =>
                    (entry.company ?? entry.label ?? '').toLowerCase().includes(company.toLowerCase())
                    && ORDER.indexOf(entry.status) >= ORDER.indexOf('applied'),
            )
        const at = now()
        tasks.push({
            id: randomUUID(),
            applicationId: applied.length === 1 ? (applied[0]?.id ?? null) : null,
            company: applied.length === 1 ? null : company,
            kind: 'other',
            ask,
            todo: String(row.todo ?? ''),
            status: /done|сделано|готово/i.test(String(row.status ?? '')) ? 'done' : 'todo',
            receivedOn: typeof row.date === 'string' ? row.date : null,
            dueOn: null,
            link: typeof row.link === 'string' && /^https?:/.test(row.link) ? row.link : null,
            externalRef: `sheets:tasks:${number(row.row) ?? ''}`,
            revision: 1,
            createdAt: at,
            updatedAt: at,
        })
        if (applied.length === 1) result.tasksLinked += 1
        result.tasks.created += 1
    }
    return {
        status: 200,
        body: result,
    }
}
