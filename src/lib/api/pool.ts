import { queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import {
    type Application,
    type ApplicationList,
    type ApplicationView,
    type AppliedBefore,
    type CreateApplicationInput,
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
}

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
            refetchInterval: query => (matchMoving(query.state.data) ? 2000 : false),
        }),
}
