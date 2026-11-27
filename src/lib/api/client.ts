import { REQUEST_ID_HEADER } from '@/lib/request-id'
import { ApiError, toApiError } from './errors'

/** Where the backend keeps its routes: `GET ${API_URL}/api/v1/profile`. */
export const UPSTREAM_PREFIX = '/api/v1'

export type ApiCall = {
    method: string
    path: string
    status: number
    durationMs: number
    requestId?: string
}

export type ApiClientOptions = {
    /** "" in the browser (same-origin /api proxy), API_URL on the server. */
    baseUrl: string
    /** Path prefix of the backend's routes: "/api" in the browser (the proxy), `UPSTREAM_PREFIX` on the server. */
    prefix?: string
    /** Extra headers per call, e.g. the request id on the server. */
    headers?: () => Record<string, string> | Promise<Record<string, string>>
    /** Default 12 s: above the /api proxy's 10 s budget, so its 504 arrives first. */
    timeoutMs?: number
    fetch?: typeof fetch
    /** Called after every answered call (logging, metrics). */
    onResponse?: (call: ApiCall) => void
}

export type RequestOptions = {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    query?: Record<string, string | number | boolean | null | undefined>
    /** JSON, or a `FormData` sent as multipart (a file upload). */
    body?: unknown
    signal?: AbortSignal
    /** This call's own timeout, for a route the gateway gives longer than the default. */
    timeoutMs?: number
    /** `text` for a plain-text answer (a CV as text): the body comes back as it is. */
    as?: 'json' | 'text'
}

export type ApiClient = {
    /** Goes before a backend route: `${api.prefix}/profile`. */
    prefix: string
    request<T>(path: string, options?: RequestOptions): Promise<T>
}

function search(query: RequestOptions['query']): string {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query ?? {})) {
        if (value !== undefined && value !== null) params.set(key, String(value))
    }
    const text = params.toString()
    return text ? `?${text}` : ''
}

function parse(text: string): unknown {
    try {
        return text ? JSON.parse(text) : undefined
    } catch {
        return undefined
    }
}

/**
 * Typed fetch for the backend contract: JSON in and out (plain text when asked), a timeout on every
 * call, non-2xx answers and network failures turned into ApiError.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
    const doFetch = options.fetch ?? fetch
    const timeoutMs = options.timeoutMs ?? 12_000

    return {
        prefix: options.prefix ?? '',
        async request<T>(
            path: string,
            { method = 'GET', query, body, signal, timeoutMs: callTimeoutMs, as = 'json' }: RequestOptions = {},
        ) {
            const url = `${options.baseUrl}${path}${search(query)}`
            const started = performance.now()
            const limitMs = callTimeoutMs ?? timeoutMs
            const timeout = AbortSignal.timeout(limitMs)
            let response: Response
            // A form goes as it is: fetch writes its multipart content type with the boundary.
            const form = body instanceof FormData
            try {
                response = await doFetch(url, {
                    method,
                    headers: {
                        accept: as === 'text' ? 'text/plain, application/json' : 'application/json',
                        ...(body !== undefined && !form
                            ? {
                                  'content-type': 'application/json',
                              }
                            : {}),
                        ...(await options.headers?.()),
                    },
                    body: form ? body : body !== undefined ? JSON.stringify(body) : undefined,
                    signal: signal
                        ? AbortSignal.any([
                              signal,
                              timeout,
                          ])
                        : timeout,
                    cache: 'no-store',
                })
            } catch (error) {
                // Cancellation by the caller (e.g. TanStack Query) must stay an abort.
                if (signal?.aborted) throw error
                const reason = timeout.aborted ? `Timed out after ${limitMs} ms` : String(error)
                throw new ApiError(0, 'UNAVAILABLE', reason)
            }

            const requestId = response.headers.get(REQUEST_ID_HEADER) ?? undefined
            options.onResponse?.({
                method,
                path,
                status: response.status,
                durationMs: Math.round(performance.now() - started),
                requestId,
            })

            const raw = response.status === 204 ? '' : await response.text()
            if (as === 'text' && response.ok) return raw as T
            const data = response.status === 204 ? undefined : parse(raw)
            if (!response.ok) throw toApiError(response.status, data, requestId)
            if (data === undefined && response.status !== 204) {
                throw new ApiError(response.status, 'INTERNAL', 'Invalid JSON in response', [], requestId)
            }
            return data as T
        },
    }
}
