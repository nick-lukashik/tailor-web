import { queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import { isApiError } from './errors'
import {
    type Application,
    type ApplicationList,
    type ApplicationView,
    type AppliedBefore,
    type CreateApplicationInput,
    type Cv,
    type CvList,
    type Match,
    type PoolQuery,
    type QueueFile,
    type QueueImport,
    type UpdateApplicationInput,
} from './types'

/** The person's pool (tailor-api-tracker) and its matches (tailor-api-generator), through the gateway. */
export const poolApi = {
    list: (api: ApiClient, query: PoolQuery, signal?: AbortSignal) =>
        api.request<ApplicationList>(`${api.prefix}/pool`, {
            query,
            signal,
        }),
    get: (api: ApiClient, id: string, signal?: AbortSignal) =>
        api.request<ApplicationView>(`${api.prefix}/pool/${encodeURIComponent(id)}`, {
            signal,
        }),
    /** Takes a vacancy of the base into the pool; 409 with `applicationId` when it is there. */
    create: (api: ApiClient, input: CreateApplicationInput) =>
        api.request<Application>(`${api.prefix}/pool`, {
            method: 'POST',
            body: input,
        }),
    /** `baseRevision` makes a change made elsewhere meanwhile a 409 (`currentRevision`). */
    update: (api: ApiClient, id: string, input: UpdateApplicationInput) =>
        api.request<Application>(`${api.prefix}/pool/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: input,
        }),
    /** A match of the application's vacancy with the current profile; `force` asks the model again. */
    match: (api: ApiClient, id: string, force: boolean) =>
        api.request<Match>(`${api.prefix}/pool/${encodeURIComponent(id)}/match`, {
            method: 'POST',
            body: {
                force,
            },
        }),
    /**
     * A new CV version from the vacancy's newest finished match and the current profile; one under
     * way is returned instead. 409 without a vacancy, or with `reason: match_missing`.
     */
    generateCv: (api: ApiClient, id: string) =>
        api.request<Cv>(`${api.prefix}/pool/${encodeURIComponent(id)}/cv`, {
            method: 'POST',
            body: {
                matchId: null,
            },
        }),
    /** The newest ready CV of the application; null when there is none (the API's 404). */
    latestCv: async (api: ApiClient, id: string, signal?: AbortSignal) => {
        try {
            return await api.request<Cv>(`${api.prefix}/pool/${encodeURIComponent(id)}/cv`, {
                signal,
            })
        } catch (error) {
            if (isApiError(error) && error.status === 404) return null
            throw error
        }
    },
    /** Every CV version of the application, newest first, with what each was made from. */
    cvs: (api: ApiClient, id: string, signal?: AbortSignal) =>
        api.request<CvList>(`${api.prefix}/pool/${encodeURIComponent(id)}/cvs`, {
            signal,
        }),
    appliedBefore: (api: ApiClient, vacancyId: string, signal?: AbortSignal) =>
        api.request<AppliedBefore>(`${api.prefix}/pool/applied-before`, {
            query: {
                vacancyId,
            },
            signal,
        }),
    /** The owner's queue sheet: links to intake, every row into the pool (30 s at the gateway). */
    importQueue: (api: ApiClient, file: QueueFile) =>
        api.request<QueueImport>(`${api.prefix}/pool/import`, {
            method: 'POST',
            body: file,
            timeoutMs: 75_000,
        }),
}

export const poolKeys = {
    all: [
        'pool',
    ] as const,
    /** The whole pool: filtered, counted and sorted in the browser. */
    entire: () =>
        [
            ...poolKeys.all,
            'entire',
        ] as const,
    application: (id: string) =>
        [
            ...poolKeys.all,
            'application',
            id,
        ] as const,
    cvs: (id: string) =>
        [
            ...poolKeys.application(id),
            'cvs',
        ] as const,
    latestCv: (id: string) =>
        [
            ...poolKeys.application(id),
            'latest-cv',
        ] as const,
}

/** The PDF of a CV version through the /api proxy: a download, or `inline` for the preview frame. */
export const cvFileUrl = (applicationId: string, cvId: string, inline = false) =>
    `/api/pool/${encodeURIComponent(applicationId)}/cvs/${encodeURIComponent(cvId)}/file${inline ? '?inline=1' : ''}`

/** Stages of a CV on its way; `ready` and `failed` end it. */
export const cvMoving = (cv: Pick<Cv, 'status'> | null | undefined) =>
    cv?.status === 'queued' || cv?.status === 'composing' || cv?.status === 'rendering'

/** Rows per request when the whole pool is read (the API's largest page). */
const POOL_PAGE = 200
/** The most rows read: an import takes at most 1000 rows, and a person adds by hand far fewer. */
export const POOL_MAX = 2000

/** Every page of the pool, in the API's queue order. */
export async function readPool(api: ApiClient, signal?: AbortSignal): Promise<ApplicationList> {
    const items: Application[] = []
    let cursor: string | null = null
    let total = 0
    do {
        const page: ApplicationList = await poolApi.list(
            api,
            {
                limit: POOL_PAGE,
                ...(cursor
                    ? {
                          cursor,
                      }
                    : {}),
            },
            signal,
        )
        items.push(...page.items)
        total = page.total
        cursor = page.nextCursor
    } while (cursor && items.length < POOL_MAX)
    return {
        items,
        total,
        nextCursor: cursor,
    }
}

/** A match still on its way: the application page polls itself while one is. */
export const matchMoving = (view: ApplicationView | undefined) =>
    view?.matchUnderWay?.status === 'queued' || view?.matchUnderWay?.status === 'running'

export const poolQueries = {
    entire: (api: ApiClient) =>
        queryOptions({
            queryKey: poolKeys.entire(),
            queryFn: ({ signal }) => readPool(api, signal),
        }),
    application: (api: ApiClient, id: string) =>
        queryOptions({
            queryKey: poolKeys.application(id),
            queryFn: ({ signal }) => poolApi.get(api, id, signal),
            refetchInterval: query =>
                matchMoving(query.state.data) || cvMoving(query.state.data?.cvUnderWay) ? 2000 : false,
        }),
    latestCv: (api: ApiClient, id: string) =>
        queryOptions({
            queryKey: poolKeys.latestCv(id),
            queryFn: ({ signal }) => poolApi.latestCv(api, id, signal),
        }),
    cvs: (api: ApiClient, id: string) =>
        queryOptions({
            queryKey: poolKeys.cvs(id),
            queryFn: ({ signal }) => poolApi.cvs(api, id, signal),
            refetchInterval: query => (query.state.data?.items.some(cvMoving) ? 3000 : false),
        }),
}
