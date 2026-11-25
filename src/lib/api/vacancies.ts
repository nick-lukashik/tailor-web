import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import {
    type IntakeInput,
    type IntakeItem,
    type IntakeProgress,
    type IntakeRunList,
    type VacancyFacets,
    type VacancyList,
    type VacancyParse,
    type VacancyQuery,
    type VacancySummary,
    type VacancyVersion,
    type VacancyView,
} from './types'

/** The filters of the base, as the address and the API write them (comma lists, `true`/`false`). */
export type VacancyFilters = Omit<VacancyQuery, 'limit' | 'cursor'>

/** Vacancies (tailor-api-gateway). The client is passed in: server or browser. */
export const vacanciesApi = {
    intake: (api: ApiClient, input: IntakeInput) =>
        api.request<IntakeProgress>(`${api.prefix}/vacancies/intake`, {
            method: 'POST',
            body: input,
        }),
    /** A JSON file of the old format, parsed in the browser and sent as it is. */
    importFile: (api: ApiClient, file: unknown) =>
        api.request<IntakeProgress>(`${api.prefix}/vacancies/intake/import`, {
            method: 'POST',
            body: {
                file,
            },
        }),
    runs: (api: ApiClient, signal?: AbortSignal) =>
        api.request<IntakeRunList>(`${api.prefix}/vacancies/intake`, {
            signal,
        }),
    run: (api: ApiClient, runId: string, signal?: AbortSignal) =>
        api.request<IntakeProgress>(`${api.prefix}/vacancies/intake/${encodeURIComponent(runId)}`, {
            signal,
        }),
    item: (api: ApiClient, rawId: string, signal?: AbortSignal) =>
        api.request<IntakeItem>(`${api.prefix}/vacancies/intake/items/${encodeURIComponent(rawId)}`, {
            signal,
        }),
    attachText: (api: ApiClient, rawId: string, text: string) =>
        api.request<IntakeItem>(`${api.prefix}/vacancies/intake/items/${encodeURIComponent(rawId)}/text`, {
            method: 'POST',
            body: {
                text,
            },
        }),
    retry: (api: ApiClient, rawId: string) =>
        api.request<IntakeItem>(`${api.prefix}/vacancies/intake/items/${encodeURIComponent(rawId)}/retry`, {
            method: 'POST',
        }),
    list: (api: ApiClient, query: VacancyQuery, signal?: AbortSignal) =>
        api.request<VacancyList>(`${api.prefix}/vacancies`, {
            query,
            signal,
        }),
    /** Each facet counted among what the other filters select. */
    facets: (api: ApiClient, filters: VacancyFilters, signal?: AbortSignal) =>
        api.request<VacancyFacets>(`${api.prefix}/vacancies/facets`, {
            query: filters,
            signal,
        }),
    get: (api: ApiClient, id: string, signal?: AbortSignal) =>
        api.request<VacancyView>(`${api.prefix}/vacancies/${encodeURIComponent(id)}`, {
            signal,
        }),
    version: (api: ApiClient, id: string, version: number, signal?: AbortSignal) =>
        api.request<VacancyVersion>(`${api.prefix}/vacancies/${encodeURIComponent(id)}/versions/${version}`, {
            signal,
        }),
    close: (api: ApiClient, id: string) =>
        api.request<VacancySummary>(`${api.prefix}/vacancies/${encodeURIComponent(id)}/close`, {
            method: 'POST',
        }),
    reopen: (api: ApiClient, id: string) =>
        api.request<VacancySummary>(`${api.prefix}/vacancies/${encodeURIComponent(id)}/reopen`, {
            method: 'POST',
        }),
    /** A new parse of the vacancy's newest text, with a new model call; 409 while one is under way. */
    reparse: (api: ApiClient, id: string) =>
        api.request<VacancyParse>(`${api.prefix}/vacancies/${encodeURIComponent(id)}/reparse`, {
            method: 'POST',
        }),
}

export const vacancyKeys = {
    all: [
        'vacancies',
    ] as const,
    lists: () =>
        [
            ...vacancyKeys.all,
            'list',
        ] as const,
    list: (filters: VacancyFilters) =>
        [
            ...vacancyKeys.lists(),
            filters,
        ] as const,
    facetsAll: () =>
        [
            ...vacancyKeys.all,
            'facets',
        ] as const,
    facets: (filters: VacancyFilters) =>
        [
            ...vacancyKeys.facetsAll(),
            filters,
        ] as const,
    card: (id: string) =>
        [
            ...vacancyKeys.all,
            'card',
            id,
        ] as const,
    version: (id: string, version: number) =>
        [
            ...vacancyKeys.card(id),
            'version',
            version,
        ] as const,
    runs: () =>
        [
            ...vacancyKeys.all,
            'runs',
        ] as const,
    run: (runId: string) =>
        [
            ...vacancyKeys.runs(),
            runId,
        ] as const,
    item: (rawId: string) =>
        [
            ...vacancyKeys.all,
            'item',
            rawId,
        ] as const,
}

/** Rows per page of the base. */
export const PAGE_SIZE = 30

/** Stages where an item waits for the system, not for the person: the run is polled while one is. */
export const MOVING_STAGES: readonly IntakeItem['stage'][] = [
    'queued',
    'fetched',
    'parsed',
]

export const vacancyQueries = {
    list: (api: ApiClient, filters: VacancyFilters) =>
        infiniteQueryOptions({
            queryKey: vacancyKeys.list(filters),
            queryFn: ({ pageParam, signal }) =>
                vacanciesApi.list(
                    api,
                    {
                        ...filters,
                        limit: PAGE_SIZE,
                        ...(pageParam
                            ? {
                                  cursor: pageParam,
                              }
                            : {}),
                    },
                    signal,
                ),
            initialPageParam: null as string | null,
            getNextPageParam: page => page.nextCursor,
            maxPages: 20,
        }),
    facets: (api: ApiClient, filters: VacancyFilters) =>
        queryOptions({
            queryKey: vacancyKeys.facets(filters),
            queryFn: ({ signal }) => vacanciesApi.facets(api, filters, signal),
            // The panel keeps the counts it has while the next ones load.
            placeholderData: keepPreviousData,
        }),
    card: (api: ApiClient, id: string) =>
        queryOptions({
            queryKey: vacancyKeys.card(id),
            queryFn: ({ signal }) => vacanciesApi.get(api, id, signal),
        }),
    version: (api: ApiClient, id: string, version: number) =>
        queryOptions({
            queryKey: vacancyKeys.version(id, version),
            queryFn: ({ signal }) => vacanciesApi.version(api, id, version, signal),
            // A saved version never changes.
            staleTime: Number.POSITIVE_INFINITY,
        }),
    runs: (api: ApiClient) =>
        queryOptions({
            queryKey: vacancyKeys.runs(),
            queryFn: ({ signal }) => vacanciesApi.runs(api, signal),
        }),
    run: (api: ApiClient, runId: string) =>
        queryOptions({
            queryKey: vacancyKeys.run(runId),
            queryFn: ({ signal }) => vacanciesApi.run(api, runId, signal),
            // Polled while an item is on its way (the stages move in the services behind).
            refetchInterval: query =>
                query.state.data?.items.some(item => MOVING_STAGES.includes(item.stage)) ? 1500 : false,
            staleTime: 0,
        }),
    /**
     * One raw item and its latest parse: followed after "Parse again" until the parse it
     * started (`parseId`) has finished.
     */
    item: (api: ApiClient, rawId: string, parseId: string) =>
        queryOptions({
            queryKey: vacancyKeys.item(rawId),
            queryFn: ({ signal }) => vacanciesApi.item(api, rawId, signal),
            refetchInterval: query => (parseFinished(query.state.data, parseId) ? false : 1500),
            staleTime: 0,
        }),
}

/** Whether the item's latest parse is the one started (`parseId`) and it has finished. */
export const parseFinished = (item: IntakeItem | undefined, parseId: string) =>
    item?.parse?.id === parseId && (item.parse.status === 'succeeded' || item.parse.status === 'failed')
