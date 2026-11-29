import { queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import {
    type Application,
    type ApplicationList,
    type ApplicationView,
    type AppliedBefore,
    type CreateApplicationInput,
    type Cv,
    type CvList,
    type EditPackInput,
    type KeepAnswerInput,
    type Match,
    type Pack,
    type PackList,
    type PoolItem,
    type PoolQuery,
    type Readiness,
    type RebuildInput,
    type RebuildOneInput,
    type RebuildResult,
    type SavedAnswer,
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
    /** Builds the stale parts (or `parts`) of applications anew; sent ones are skipped (D-175). Up to 100. */
    rebuild: (api: ApiClient, input: RebuildInput) =>
        api.request<RebuildResult>(`${api.prefix}/pool/rebuild`, {
            method: 'POST',
            body: input,
        }),
    rebuildOne: (api: ApiClient, id: string, input: RebuildOneInput) =>
        api.request<RebuildResult>(`${api.prefix}/pool/${encodeURIComponent(id)}/rebuild`, {
            method: 'POST',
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
    /** Every CV version of the application, newest first, with what each was made from. */
    cvs: (api: ApiClient, id: string, signal?: AbortSignal) =>
        api.request<CvList>(`${api.prefix}/pool/${encodeURIComponent(id)}/cvs`, {
            signal,
        }),
    /** A ready version as plain text in print order (to compare versions). */
    cvText: (api: ApiClient, id: string, cvId: string, signal?: AbortSignal) =>
        api.request<string>(`${api.prefix}/pool/${encodeURIComponent(id)}/cvs/${encodeURIComponent(cvId)}/text`, {
            signal,
            as: 'text',
        }),
    /** A new pack version (the apply-form answers and the texts); one under way is returned instead. */
    makePack: (api: ApiClient, id: string) =>
        api.request<Pack>(`${api.prefix}/pool/${encodeURIComponent(id)}/pack`, {
            method: 'POST',
        }),
    /** Every pack version, newest first, with the person's edits in. */
    packs: (api: ApiClient, id: string, signal?: AbortSignal) =>
        api.request<PackList>(`${api.prefix}/pool/${encodeURIComponent(id)}/packs`, {
            signal,
        }),
    /** The person's own text or answer; an empty text goes back to the made one. */
    editPack: (api: ApiClient, id: string, packId: string, edit: EditPackInput) =>
        api.request<Pack>(`${api.prefix}/pool/${encodeURIComponent(id)}/packs/${encodeURIComponent(packId)}`, {
            method: 'PATCH',
            body: edit,
        }),
    /** Keep a form answer in the profile's answers bank (a new profile version). */
    keepAnswer: (api: ApiClient, id: string, packId: string, key: string, input: KeepAnswerInput) =>
        api.request<SavedAnswer>(
            `${api.prefix}/pool/${encodeURIComponent(id)}/packs/${encodeURIComponent(packId)}/answers/${encodeURIComponent(key)}/keep`,
            {
                method: 'POST',
                body: input,
            },
        ),
    appliedBefore: (api: ApiClient, vacancyId: string, signal?: AbortSignal) =>
        api.request<AppliedBefore>(`${api.prefix}/pool/applied-before`, {
            query: {
                vacancyId,
            },
            signal,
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
    cvText: (id: string, cvId: string) =>
        [
            ...poolKeys.cvs(id),
            cvId,
            'text',
        ] as const,
    packs: (id: string) =>
        [
            ...poolKeys.application(id),
            'packs',
        ] as const,
}

/** The PDF of a CV version through the /api proxy: a download, or `inline` for the preview frame. */
export const cvFileUrl = (applicationId: string, cvId: string, inline = false) =>
    `/api/pool/${encodeURIComponent(applicationId)}/cvs/${encodeURIComponent(cvId)}/file${inline ? '?inline=1' : ''}`

/** Page 1 of a ready CV version as a PNG (about 1200 px wide), for phones where a PDF frame shows nothing. */
export const cvPreviewUrl = (applicationId: string, cvId: string) =>
    `/api/pool/${encodeURIComponent(applicationId)}/cvs/${encodeURIComponent(cvId)}/preview.png`

/** The pack's cover letter (edited, else as made) as a one-page PDF, for an upload field. */
export const coverLetterUrl = (applicationId: string, packId: string) =>
    `/api/pool/${encodeURIComponent(applicationId)}/packs/${encodeURIComponent(packId)}/cover-letter.pdf`

/** Stages of a CV on its way; `ready` and `failed` end it. */
export const cvMoving = (cv: Pick<Cv, 'status'> | null | undefined) =>
    cv?.status === 'queued' || cv?.status === 'composing' || cv?.status === 'checking' || cv?.status === 'rendering'

/** Whether a part of an application is being made (its match, CV or materials): its row is read again. */
export const readinessMoving = (readiness: Readiness | null | undefined) =>
    readiness != null
    && [
        readiness.match,
        readiness.cv,
        readiness.answers,
        readiness.letters,
    ].includes('running')

/**
 * Rows per request when the whole pool is read. The API takes 200, but then gives the CV of the
 * first 100 rows of a page only (seen on the stand, 1.5): 100 keeps every row's CV.
 */
const POOL_PAGE = 100
/** The most rows read: an import takes at most 1000 rows, and a person adds by hand far fewer. */
export const POOL_MAX = 2000

/** Every page of the pool, in the API's queue order. */
export async function readPool(api: ApiClient, signal?: AbortSignal): Promise<ApplicationList> {
    const items: PoolItem[] = []
    const unavailable = new Set<ApplicationList['unavailable'][number]>()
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
        for (const service of page.unavailable) unavailable.add(service)
        total = page.total
        cursor = page.nextCursor
    } while (cursor && items.length < POOL_MAX)
    return {
        items,
        total,
        nextCursor: cursor,
        unavailable: [
            ...unavailable,
        ],
    }
}

/** Stages of a pack on its way; `ready` and `failed` end it. */
export const packMoving = (pack: Pick<Pack, 'status'> | null | undefined) =>
    pack?.status === 'queued' || pack?.status === 'writing' || pack?.status === 'checking'

/** A match still on its way: the application page polls itself while one is. */
export const matchMoving = (view: ApplicationView | undefined) =>
    view?.matchUnderWay?.status === 'queued' || view?.matchUnderWay?.status === 'running'

export const poolQueries = {
    entire: (api: ApiClient) =>
        queryOptions({
            queryKey: poolKeys.entire(),
            queryFn: ({ signal }) => readPool(api, signal),
            // Each row carries its newest CV and its readiness: the pool is read again while one of them moves.
            refetchInterval: query =>
                query.state.data?.items.some(row => cvMoving(row.cv) || readinessMoving(row.readiness)) ? 5000 : false,
        }),
    application: (api: ApiClient, id: string) =>
        queryOptions({
            queryKey: poolKeys.application(id),
            queryFn: ({ signal }) => poolApi.get(api, id, signal),
            refetchInterval: query =>
                matchMoving(query.state.data) || cvMoving(query.state.data?.cvUnderWay) ? 2000 : false,
        }),
    cvs: (api: ApiClient, id: string) =>
        queryOptions({
            queryKey: poolKeys.cvs(id),
            queryFn: ({ signal }) => poolApi.cvs(api, id, signal),
            refetchInterval: query => (query.state.data?.items.some(cvMoving) ? 3000 : false),
        }),
    cvText: (api: ApiClient, id: string, cvId: string) =>
        queryOptions({
            queryKey: poolKeys.cvText(id, cvId),
            queryFn: ({ signal }) => poolApi.cvText(api, id, cvId, signal),
            // A ready version never changes.
            staleTime: Number.POSITIVE_INFINITY,
        }),
    packs: (api: ApiClient, id: string) =>
        queryOptions({
            queryKey: poolKeys.packs(id),
            queryFn: ({ signal }) => poolApi.packs(api, id, signal),
            refetchInterval: query => (packMoving(query.state.data?.items[0]) ? 2500 : false),
        }),
}
