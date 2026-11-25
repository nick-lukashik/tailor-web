import { queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import { isApiError } from './errors'
import { type Me, type Profile, type ProfileVersion, type ProfileVersionSummary, type SavedProfile } from './types'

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
