// In-memory implementation of the tailor-api-gateway contract (./openapi.json): the
// profile here, the vacancies in ./vacancies.ts. For
// e2e tests and for working on the frontend without a backend:
//   pnpm mock:api                 # http://localhost:4001 (the gateway's port)
//   PORT=4010 pnpm mock:api
// The document is validated by the contract itself (the gateway's OpenAPI document, src/lib/profile/json-schema.ts)
// plus the service's checks across sections (./profile-checks.ts), so a refused save names the same
// paths, codes and sentences.
//
// The caller: no Authorization is a local visitor (the backend's "open" mode), let
// in. `Bearer <header>.<payload>.<random>` (the unsigned JWT-shaped tokens of
// e2e/mock-id.mjs) is the payload's `sub`; without `tailor` in its `roles` it gets 403
// FORBIDDEN everywhere but /api/v1/me. Anything else is a 401. Profiles are kept per user;
// the local visitor starts with the seed (./seed.ts) saved as version 1.
//
// Test hooks:
//   POST /__mock/reset              back to the seed, request log cleared
//   GET  /__mock/requests           the requests that arrived since (method, path, headers, body size)
//   POST /__mock/profile/clear      the local visitor has no profile (GET /profile is 404)
//   POST /__mock/profile/bump       saves the current document again, as another tab would (a 409 for the page)
//   POST /__mock/pdf {"mode"}       "ok" | "busy" (503 with retry-after) | "unprocessable" (422) for GET /api/v1/profile/cv.pdf
//   GET  /__mock/vacancies/<company> {"id"} of a seeded vacancy (./vacancies.ts)
//   POST /__mock/vacancies/clear    the base, the intake runs and the pool are empty
//   POST /__mock/pool/clear         the pool is empty (./pool.ts: applications, matches and CVs)
//   POST /__mock/cv/fail            the next CV version fails (fit_failed)
//   POST /__mock/agenda/quiet       Northwind's interviews are over and it is quiet for three weeks ("no answer?")
//   POST /__mock/vacancies/many {"count"}  that many more open vacancies, for paging
// Intake (./vacancies.ts): a link with "needs-text" cannot be read (403), a text with
// "!fail" fails to parse once, a link already in the base is a duplicate; each GET of a
// run moves its items one stage on.
// A document whose career.headline is "!slow" never gets an answer to its PUT.
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
// biome-ignore lint/style/useImportType: Node's type stripping keeps an inline-type import, and the types have no runtime module.
import type { ProfileDocument } from '../../src/lib/api/types.ts'
import { schemaOf, validate, withDefaults } from '../../src/lib/profile/json-schema.ts'
import { BASE_CV_MAX_BYTES, baseCvPreview, filePart, importBaseCv } from './base-cv.ts'
import { clearPool, failNextCv, handlePool, quietNorthwind, resetPool } from './pool.ts'
import { crossChecks } from './profile-checks.ts'
import { seedDocument } from './seed.ts'
import { addMany, clearVacancies, handleVacancies, resetVacancies, seededVacancy } from './vacancies.ts'

type Issue = {
    path: string
    message: string
    code?: string
}

/** The codes of the backend's own cross-checks, by their sentences. */
const CROSS_CHECKS: [
    RegExp,
    string,
][] = [
    [
        /^duplicate id/,
        'duplicate_id',
    ],
    [
        /^no employment/,
        'unknown_employment',
    ],
    [
        /^no project/,
        'unknown_project',
    ],
    [
        /^no case/,
        'unknown_case',
    ],
    [
        /already in the base CV$/,
        'duplicate_id',
    ],
    [
        /belongs to employment/,
        'case_of_other_employment',
    ],
]

const crossCode = (message: string) => CROSS_CHECKS.find(([pattern]) => pattern.test(message))?.[1] ?? 'custom'
/** One request as it arrived, for tests of what the web's proxy forwards. */
type Received = {
    method: string
    path: string
    headers: IncomingMessage['headers']
    bodyBytes?: number
    aborted: boolean
}
type Version = {
    version: number
    sha256: string
    createdAt: string
    document: ProfileDocument
}

const port = Number(process.env.PORT ?? 4001)
const saveDelayMs = Number(process.env.MOCK_DELAY_MS ?? 200)
const openapi = readFileSync(new URL('./openapi.json', import.meta.url), 'utf8')
/** The document's JSON Schema from the contract: what `GET /profile/schema` answers, with its defaults. */
const jsonSchema = schemaOf(JSON.parse(openapi), 'ProfileDocument')
/** A document as the service stores it: its defaults filled in. */
const complete = (document: unknown) => withDefaults(jsonSchema, jsonSchema, document) as ProfileDocument
const LOCAL_VISITOR = '00000000-0000-4000-8000-000000000000'
const MAX_VERSIONS = 100
const PREFIX = '/api/v1'

/** Versions per user, oldest first; the last one is the profile. */
let profiles = new Map<string, Version[]>()
let received: Received[] = []
let pdfMode: 'ok' | 'busy' | 'unprocessable' = 'ok'

/** A minimal one-page PDF: what the backend streams for the master CV. */
const MOCK_PDF = Buffer.from(
    [
        '%PDF-1.4',
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
        '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >> endobj',
        'trailer << /Root 1 0 R >>',
        '%%EOF',
        '',
    ].join('\n'),
    'latin1',
)
const MOCK_CV_FILE_NAME = 'Alex-Example-Senior-Full-Stack-Engineer-CV.pdf'

/** Keys sorted at every level, as the backend hashes a document. */
function canonical(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(canonical)
    if (typeof value !== 'object' || value === null) return value
    return Object.fromEntries(
        Object.keys(value)
            .sort()
            .map(key => [
                key,
                canonical((value as Record<string, unknown>)[key]),
            ]),
    )
}

function store(userId: string, document: ProfileDocument, at = new Date()): Version {
    const versions = profiles.get(userId) ?? []
    const saved: Version = {
        version: (versions.at(-1)?.version ?? 0) + 1,
        sha256: createHash('sha256')
            .update(JSON.stringify(canonical(document)))
            .digest('hex'),
        createdAt: at.toISOString(),
        document,
    }
    profiles.set(
        userId,
        [
            ...versions,
            saved,
        ].slice(-MAX_VERSIONS),
    )
    return saved
}

function seed() {
    resetVacancies()
    resetPool()
    profiles = new Map()
    received = []
    pdfMode = 'ok'
    const document = complete(seedDocument)
    const problems = validate(jsonSchema, jsonSchema, document)
    if (problems.length > 0) throw new Error(`The seed breaks the contract: ${JSON.stringify(problems)}`)
    // Three versions, so the history has something to open: the headline changed twice.
    const day = 24 * 60 * 60 * 1000
    const start = Date.parse('2026-01-10T09:00:00.000Z')
    const headlines = [
        'Full-Stack Engineer',
        'Senior Engineer',
        document.career.headline,
    ]
    headlines.forEach((headline, index) => {
        store(
            LOCAL_VISITOR,
            {
                ...document,
                career: {
                    ...document.career,
                    headline,
                },
            },
            new Date(start + index * day),
        )
    })
}

type Caller = {
    userId: string
    allowed: boolean
}

/** Who calls, or null for a token the mock does not know. */
function callerOf(req: IncomingMessage): Caller | null {
    const header = req.headers.authorization
    if (!header)
        return {
            userId: LOCAL_VISITOR,
            allowed: true,
        }
    const payload = /^Bearer [\w-]+\.([\w-]+)\.[\w-]+$/.exec(header)?.[1]
    if (!payload) return null
    try {
        const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
            sub?: unknown
            roles?: unknown
        }
        if (typeof claims.sub !== 'string' || !/^[0-9a-f-]{36}$/.test(claims.sub)) return null
        return {
            userId: claims.sub,
            allowed: Array.isArray(claims.roles) && claims.roles.includes('tailor'),
        }
    } catch {
        return null
    }
}

function send(res: ServerResponse, status: number, body: unknown, requestId: string, headers = {}) {
    res.writeHead(status, {
        'content-type': 'application/json',
        'x-request-id': requestId,
        ...headers,
    })
    res.end(body === undefined ? '' : JSON.stringify(body))
}

function fail(
    res: ServerResponse,
    status: number,
    code: string,
    message: string,
    requestId: string,
    extra: {
        details?: Issue[]
        headers?: Record<string, string>
    } = {},
) {
    send(
        res,
        status,
        {
            code,
            message,
            ...(extra.details
                ? {
                      details: extra.details,
                  }
                : {}),
            requestId,
        },
        requestId,
        extra.headers,
    )
}

async function readJson(req: IncomingMessage, record?: Received): Promise<unknown> {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const raw = Buffer.concat(chunks)
    if (record) record.bodyBytes = raw.byteLength
    const text = raw.toString('utf8')
    return text ? JSON.parse(text) : undefined
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

type Issues = {
    path: string
    message: string
    code: string
}[]

/** A save's body as the service reads it: `{ document, baseVersion? }`; the problems as it reports them. */
function readSave(body: unknown):
    | {
          ok: true
          document: ProfileDocument
          baseVersion?: number
      }
    | {
          ok: false
          issues: Issues
      } {
    const record = (typeof body === 'object' && body !== null && !Array.isArray(body) ? body : {}) as Record<
        string,
        unknown
    >
    const issues: Issues = []
    const extra = Object.keys(record).filter(key => key !== 'document' && key !== 'baseVersion')
    if (extra.length > 0)
        issues.push({
            path: '',
            message: `Unrecognized key${extra.length > 1 ? 's' : ''}: ${extra.map(key => `"${key}"`).join(', ')}`,
            code: 'unrecognized_keys',
        })
    const { baseVersion } = record
    if (baseVersion !== undefined && !(Number.isInteger(baseVersion) && (baseVersion as number) >= 0))
        issues.push({
            path: 'baseVersion',
            message: 'Invalid input: expected int, received number',
            code: 'invalid_type',
        })
    const document = complete(record.document ?? {})
    // As the service: the document's shape first, its references across sections when the shape holds.
    const shape = validate(jsonSchema, jsonSchema, document)
    const problems =
        shape.length > 0
            ? shape
            : crossChecks(document).map(issue => ({
                  ...issue,
                  code: crossCode(issue.message),
              }))
    issues.push(
        ...problems.map(problem => ({
            // As the backend reports them: dotted, from the body (`document.person.email`).
            path: [
                'document',
                ...problem.path,
            ]
                .map(String)
                .join('.'),
            message: problem.message,
            code: problem.code,
        })),
    )
    return issues.length > 0
        ? {
              ok: false,
              issues,
          }
        : {
              ok: true,
              document,
              ...(typeof baseVersion === 'number'
                  ? {
                        baseVersion,
                    }
                  : {}),
          }
}

async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://mock')
    const incoming = req.headers['x-request-id']
    const requestId = typeof incoming === 'string' && incoming ? incoming : randomUUID()
    const method = req.method ?? 'GET'
    // The backend's routes live under /api/v1; the probes, the OpenAPI document and the hooks do not.
    const path = url.pathname.startsWith(`${PREFIX}/`) ? url.pathname.slice(PREFIX.length) : `!${url.pathname}`
    const raw = url.pathname
    const ok = () => send(res, 204, undefined, requestId)

    if (method === 'GET' && (raw === '/health/ready' || raw === '/health/live')) {
        return send(
            res,
            200,
            {
                status: 'ok',
            },
            requestId,
        )
    }
    if (method === 'GET' && raw === '/openapi.json') {
        res.writeHead(200, {
            'content-type': 'application/json',
        })
        return res.end(openapi)
    }
    if (method === 'POST' && raw === '/__mock/reset') {
        seed()
        return ok()
    }
    if (method === 'GET' && raw === '/__mock/requests') return send(res, 200, received, requestId)
    if (method === 'POST' && raw === '/__mock/vacancies/clear') {
        clearVacancies()
        clearPool()
        return ok()
    }
    if (method === 'POST' && raw === '/__mock/cv/fail') {
        failNextCv()
        return ok()
    }
    if (method === 'POST' && raw === '/__mock/agenda/quiet') {
        quietNorthwind()
        return ok()
    }
    if (method === 'POST' && raw === '/__mock/pool/clear') {
        clearPool()
        return ok()
    }
    if (method === 'POST' && raw === '/__mock/vacancies/many') {
        const body = (await readJson(req).catch(() => ({}))) as {
            count?: number
        }
        addMany(Math.min(Number(body.count) || 0, 500))
        return ok()
    }
    const seededPath = /^\/__mock\/vacancies\/(.+)$/.exec(raw)
    if (method === 'GET' && seededPath) {
        const id = seededVacancy(decodeURIComponent(seededPath[1] ?? ''))
        return id
            ? send(
                  res,
                  200,
                  {
                      id,
                  },
                  requestId,
              )
            : fail(res, 404, 'NOT_FOUND', 'No such seeded vacancy', requestId)
    }
    if (method === 'POST' && raw === '/__mock/profile/clear') {
        profiles.delete(LOCAL_VISITOR)
        return ok()
    }
    if (method === 'POST' && raw === '/__mock/profile/bump') {
        const current = profiles.get(LOCAL_VISITOR)?.at(-1)
        if (!current) return fail(res, 404, 'NOT_FOUND', 'Profile not found', requestId)
        store(LOCAL_VISITOR, current.document)
        return ok()
    }
    if (method === 'POST' && raw === '/__mock/pdf') {
        const body = (await readJson(req)) as
            | {
                  mode?: unknown
              }
            | undefined
        if (body?.mode !== 'ok' && body?.mode !== 'busy' && body?.mode !== 'unprocessable')
            return fail(res, 400, 'VALIDATION_FAILED', 'mode: ok | busy | unprocessable', requestId)
        pdfMode = body.mode
        return ok()
    }

    const record: Received = {
        method,
        path: raw,
        headers: req.headers,
        aborted: false,
    }
    received.push(record)
    if (received.length > 100) received.shift()
    res.on('close', () => {
        if (!res.writableFinished) record.aborted = true
    })

    const who = callerOf(req)
    if (!who) return fail(res, 401, 'UNAUTHORIZED', 'Invalid or expired access token', requestId)
    const caller = who.userId
    if (method === 'GET' && path === '/me') {
        return send(
            res,
            200,
            {
                userId: caller,
                allowed: who.allowed,
            },
            requestId,
        )
    }
    if (!who.allowed) return fail(res, 403, 'FORBIDDEN', 'Forbidden', requestId)

    if (path.startsWith('/vacancies') || path.startsWith('/pool')) {
        let body: unknown
        if (method === 'POST' || method === 'PATCH') {
            try {
                body = await readJson(req, record)
            } catch {
                return fail(res, 400, 'VALIDATION_FAILED', 'Body is not JSON', requestId)
            }
        }
        const reply =
            handleVacancies(method, path, url.searchParams, body) ?? handlePool(method, path, url.searchParams, body)
        if (reply?.text !== undefined) {
            res.writeHead(reply.status, {
                'content-type': 'text/plain; charset=utf-8',
                'cache-control': 'private, no-store',
                'x-request-id': requestId,
            })
            return res.end(reply.text)
        }
        if (reply?.file) {
            res.writeHead(reply.status, {
                'content-type': reply.file.type,
                'content-disposition': reply.file.disposition,
                'content-length': String(reply.file.bytes.length),
                'cache-control': 'private, no-store',
                'x-request-id': requestId,
            })
            return res.end(reply.file.bytes)
        }
        if (reply)
            return send(
                res,
                reply.status,
                reply.body && typeof reply.body === 'object' && 'code' in reply.body
                    ? {
                          ...reply.body,
                          requestId,
                      }
                    : reply.body,
                requestId,
            )
    }

    const versions = profiles.get(caller) ?? []
    const current = versions.at(-1)

    if (method === 'GET' && path === '/profile') {
        if (!current) return fail(res, 404, 'NOT_FOUND', 'Profile not found', requestId)
        return send(
            res,
            200,
            {
                version: current.version,
                updatedAt: current.createdAt,
                document: current.document,
            },
            requestId,
        )
    }
    if (method === 'GET' && path === '/profile/schema') return send(res, 200, jsonSchema, requestId)
    if (method === 'POST' && path === '/profile/base-cv/import') {
        const chunks: Buffer[] = []
        let size = 0
        for await (const chunk of req) {
            size += (chunk as Buffer).byteLength
            if (size <= BASE_CV_MAX_BYTES + 64 * 1024) chunks.push(chunk as Buffer)
        }
        record.bodyBytes = size
        const raw = Buffer.concat(chunks)
        const file = filePart(raw, req.headers['content-type'])
        const reply = importBaseCv(file, file ? Buffer.byteLength(file.text, 'latin1') : size, Boolean(current))
        return send(
            res,
            reply.status,
            reply.status === 200
                ? reply.body
                : {
                      ...(reply.body as object),
                      requestId,
                  },
            requestId,
        )
    }
    if (method === 'GET' && path === '/profile/base-cv/preview') {
        if (!current) return fail(res, 404, 'NOT_FOUND', 'Profile not found', requestId)
        return send(res, 200, baseCvPreview(current.document, current.version), requestId)
    }
    if (method === 'GET' && path === '/profile/versions') {
        return send(
            res,
            200,
            versions
                .map(({ version, sha256, createdAt }) => ({
                    version,
                    sha256,
                    createdAt,
                }))
                .reverse(),
            requestId,
        )
    }
    const versionPath = /^\/profile\/versions\/(\d+)$/.exec(path)
    if (method === 'GET' && versionPath) {
        const found = versions.find(item => item.version === Number(versionPath[1]))
        if (!found) return fail(res, 404, 'NOT_FOUND', 'Profile version not found', requestId)
        return send(
            res,
            200,
            {
                version: found.version,
                createdAt: found.createdAt,
                document: found.document,
            },
            requestId,
        )
    }
    if (method === 'GET' && path === '/profile/cv.pdf') {
        if (!current) return fail(res, 404, 'NOT_FOUND', 'Profile not found', requestId)
        if (pdfMode === 'busy')
            return fail(res, 503, 'UNAVAILABLE', 'The PDF tool is busy, retry later', requestId, {
                headers: {
                    'retry-after': '5',
                },
            })
        if (pdfMode === 'unprocessable')
            return fail(res, 422, 'UNPROCESSABLE', 'The profile does not make a CV', requestId)
        res.writeHead(200, {
            'content-type': 'application/pdf',
            'content-disposition': `inline; filename="${MOCK_CV_FILE_NAME}"`,
            'content-length': String(MOCK_PDF.length),
            'cache-control': 'private, no-store',
            'x-request-id': requestId,
        })
        return res.end(MOCK_PDF)
    }
    if (method === 'PUT' && path === '/profile') {
        let body: unknown
        try {
            body = await readJson(req, record)
        } catch {
            return fail(res, 400, 'VALIDATION_FAILED', 'Body is not JSON', requestId)
        }
        const parsed = readSave(body)
        await sleep(saveDelayMs)
        if (!parsed.ok)
            return fail(res, 400, 'VALIDATION_FAILED', 'Request validation failed', requestId, {
                details: parsed.issues,
            })
        const { document, baseVersion } = parsed
        // Never answers: the caller's deadline is under test.
        if (document.career.headline === '!slow') return
        if (baseVersion !== undefined && baseVersion !== (current?.version ?? 0))
            return send(
                res,
                409,
                {
                    code: 'CONFLICT',
                    message: `The profile is at version ${current?.version ?? 0}, not ${baseVersion}`,
                    currentVersion: current?.version ?? 0,
                    requestId,
                },
                requestId,
            )
        const saved = store(caller, document)
        return send(
            res,
            200,
            {
                version: saved.version,
                sha256: saved.sha256,
                updatedAt: saved.createdAt,
            },
            requestId,
        )
    }

    return fail(res, 404, 'NOT_FOUND', `No route ${method} ${raw}`, requestId)
}

seed()
createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
        console.error(error)
        if (!res.headersSent) fail(res, 500, 'INTERNAL', 'Mock crashed', randomUUID())
    })
}).listen(port, () => {
    console.log(`mock API on http://localhost:${port}`)
})
