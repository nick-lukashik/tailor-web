import { queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import { isApiError } from './errors'
import {
    type BaseCvImport,
    type BaseCvPreview,
    type Me,
    type Profile,
    type ProfileVersion,
    type ProfileVersionSummary,
    type SavedProfile,
} from './types'

/** The master CV of the saved profile, through this site's /api proxy (a PDF, not JSON). */
export const MASTER_CV_PATH = '/api/profile/cv.pdf'

/**
 * The caller and their profile (tailor-api-profile, through tailor-api-gateway). The client is passed in: the
 * server's goes straight to the backend, the browser's through `/api` on this origin.
 */
export const profileApi = {
    me: (api: ApiClient, signal?: AbortSignal) =>
        api.request<Me>(`${api.prefix}/me`, {
            signal,
        }),
    /** The profile, or null before the first save (the backend's 404). */
    find: async (api: ApiClient, signal?: AbortSignal): Promise<Profile | null> => {
        try {
            return await api.request<Profile>(`${api.prefix}/profile`, {
                signal,
            })
        } catch (error) {
            if (isApiError(error) && error.status === 404) return null
            throw error
        }
    },
    /**
     * The whole document; the backend validates it and answers the new version.
     * `baseVersion`: the version the edit started from, so a save made elsewhere
     * since is a 409 instead of being overwritten (0: nothing was saved yet).
     */
    save: (api: ApiClient, document: unknown, baseVersion: number) =>
        api.request<SavedProfile>(`${api.prefix}/profile`, {
            method: 'PUT',
            body: {
                document,
                baseVersion,
            },
        }),
    /**
     * A CV file (`.tex` or PDF, 2 MiB at most) read into a base CV, nothing saved (D-179): the structure,
     * the bullets matched to cases and the ones proposed as new cases.
     */
    importBaseCv: (api: ApiClient, file: Blob, name: string) => {
        const form = new FormData()
        form.append('file', file, name)
        return api.request<BaseCvImport>(`${api.prefix}/profile/base-cv/import`, {
            method: 'POST',
            body: form,
            timeoutMs: 30_000,
        })
    },
    /** What the saved base CV prints: title, stack line, summary, employments with their bullets, skill rows. */
    baseCvPreview: (api: ApiClient, signal?: AbortSignal) =>
        api.request<BaseCvPreview>(`${api.prefix}/profile/base-cv/preview`, {
            signal,
        }),
    /** The JSON Schema of the document the backend takes, with its defaults. */
    schema: (api: ApiClient, signal?: AbortSignal) =>
        api.request<unknown>(`${api.prefix}/profile/schema`, {
            signal,
        }),
    versions: (api: ApiClient, signal?: AbortSignal) =>
        api.request<ProfileVersionSummary[]>(`${api.prefix}/profile/versions`, {
            signal,
        }),
    version: (api: ApiClient, version: number, signal?: AbortSignal) =>
        api.request<ProfileVersion>(`${api.prefix}/profile/versions/${version}`, {
            signal,
        }),
}

export const profileKeys = {
    all: [
        'profile',
    ] as const,
    current: () =>
        [
            ...profileKeys.all,
            'current',
        ] as const,
    versions: () =>
        [
            ...profileKeys.all,
            'versions',
        ] as const,
    schema: () =>
        [
            ...profileKeys.all,
            'schema',
        ] as const,
    baseCvPreview: () =>
        [
            ...profileKeys.all,
            'base-cv-preview',
        ] as const,
    version: (version: number) =>
        [
            ...profileKeys.versions(),
            version,
        ] as const,
}

export const profileQueries = {
    current: (api: ApiClient) =>
        queryOptions({
            queryKey: profileKeys.current(),
            queryFn: ({ signal }) => profileApi.find(api, signal),
            // The form owns the document while it is open: nothing refetches under an edit.
            staleTime: Number.POSITIVE_INFINITY,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
        }),
    /** Read when asked for; a save makes it stale (`profileKeys.all`). */
    baseCvPreview: (api: ApiClient) =>
        queryOptions({
            queryKey: profileKeys.baseCvPreview(),
            queryFn: ({ signal }) => profileApi.baseCvPreview(api, signal),
            staleTime: 0,
            retry: false,
        }),
    /** Read only before the first save: the blank document takes the backend's default CV rules. */
    schema: (api: ApiClient) =>
        queryOptions({
            queryKey: profileKeys.schema(),
            queryFn: ({ signal }) => profileApi.schema(api, signal),
            staleTime: Number.POSITIVE_INFINITY,
            retry: false,
        }),
    versions: (api: ApiClient) =>
        queryOptions({
            queryKey: profileKeys.versions(),
            queryFn: ({ signal }) => profileApi.versions(api, signal),
            staleTime: 0,
        }),
    version: (api: ApiClient, version: number) =>
        queryOptions({
            queryKey: profileKeys.version(version),
            queryFn: ({ signal }) => profileApi.version(api, version, signal),
            // A saved version never changes.
            staleTime: Number.POSITIVE_INFINITY,
        }),
}
