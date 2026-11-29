import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import {
    type IntakeInput,
    type IntakeItem,
    type IntakeProgress,
    type IntakeRunList,
    type VacancyFacets,
    type VacancyList,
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
    facets: (api: ApiClient, signal?: AbortSignal) =>
        api.request<VacancyFacets>(`${api.prefix}/vacancies/facets`, {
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
    facets: () =>
        [
            ...vacancyKeys.all,
            'facets',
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
    facets: (api: ApiClient) =>
        queryOptions({
            queryKey: vacancyKeys.facets(),
            queryFn: ({ signal }) => vacanciesApi.facets(api, signal),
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
}
