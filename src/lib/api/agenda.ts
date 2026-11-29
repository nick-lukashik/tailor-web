import { queryOptions } from '@tanstack/react-query'
import { type ApiClient } from './client'
import { poolKeys } from './pool'
import {
    type Application,
    type CreateInterviewInput,
    type CreateTaskInput,
    type Funnel,
    type Interview,
    type InterviewList,
    type NeedsText,
    type SheetsFile,
    type SheetsImportResult,
    type Task,
    type TaskList,
    type TodayView,
    type TrackerSettings,
    type UpdateInterviewInput,
    type UpdateTaskInput,
    type UpdateTrackerSettingsInput,
} from './types'

const pool = (api: ApiClient) => `${api.prefix}/pool`
const id = (value: string) => encodeURIComponent(value)

/**
 * The agenda of the pool (tailor-api-tracker through the gateway): the day, the funnel,
 * interviews, mail tasks, links waiting for a text, the settings and the import of the
 * owner's other sheets.
 */
export const agendaApi = {
    today: (api: ApiClient, signal?: AbortSignal) =>
        api.request<TodayView>(`${pool(api)}/today`, {
            query: {
                limit: 50,
            },
            signal,
        }),
    funnel: (api: ApiClient, signal?: AbortSignal) =>
        api.request<Funnel>(`${pool(api)}/funnel`, {
            signal,
        }),
    interviews: (
        api: ApiClient,
        query: {
            from?: string
            to?: string
            applicationId?: string
        },
        signal?: AbortSignal,
    ) =>
        api.request<InterviewList>(`${pool(api)}/interviews`, {
            query: {
                ...query,
                limit: 500,
            },
            signal,
        }),
    addInterview: (api: ApiClient, applicationId: string, input: CreateInterviewInput) =>
        api.request<Interview>(`${pool(api)}/${id(applicationId)}/interviews`, {
            method: 'POST',
            body: input,
        }),
    updateInterview: (api: ApiClient, interviewId: string, input: UpdateInterviewInput) =>
        api.request<Interview>(`${pool(api)}/interviews/${id(interviewId)}`, {
            method: 'PATCH',
            body: input,
        }),
    tasks: (
        api: ApiClient,
        query: {
            status?: string
            applicationId?: string
        },
        signal?: AbortSignal,
    ) =>
        api.request<TaskList>(`${pool(api)}/tasks`, {
            query: {
                ...query,
                limit: 500,
            },
            signal,
        }),
    addTask: (api: ApiClient, input: CreateTaskInput) =>
        api.request<Task>(`${pool(api)}/tasks`, {
            method: 'POST',
            body: input,
        }),
    updateTask: (api: ApiClient, taskId: string, input: UpdateTaskInput) =>
        api.request<Task>(`${pool(api)}/tasks/${id(taskId)}`, {
            method: 'PATCH',
            body: input,
        }),
    needsText: (api: ApiClient, signal?: AbortSignal) =>
        api.request<NeedsText>(`${pool(api)}/needs-text`, {
            signal,
        }),
    settings: (api: ApiClient, signal?: AbortSignal) =>
        api.request<TrackerSettings>(`${pool(api)}/settings`, {
            signal,
        }),
    updateSettings: (api: ApiClient, input: UpdateTrackerSettingsInput) =>
        api.request<TrackerSettings>(`${pool(api)}/settings`, {
            method: 'PATCH',
            body: input,
        }),
    followUp: (api: ApiClient, applicationId: string, note = '') =>
        api.request<Application>(`${pool(api)}/${id(applicationId)}/follow-up`, {
            method: 'POST',
            body: {
                note,
            },
        }),
    importSheets: (api: ApiClient, file: SheetsFile) =>
        api.request<SheetsImportResult>(`${pool(api)}/import/sheets`, {
            method: 'POST',
            body: file,
            // The gateway gives the sheets' import 30 s, as the queue's.
            timeoutMs: 75_000,
        }),
}

/** Under the pool's keys: a change of an application refreshes the day too, and the reverse. */
export const agendaKeys = {
    all: [
        ...poolKeys.all,
        'agenda',
    ] as const,
    today: () =>
        [
            ...agendaKeys.all,
            'today',
        ] as const,
    funnel: () =>
        [
            ...agendaKeys.all,
            'funnel',
        ] as const,
    interviews: (applicationId?: string) =>
        [
            ...agendaKeys.all,
            'interviews',
            applicationId ?? 'all',
        ] as const,
    tasks: (applicationId?: string) =>
        [
            ...agendaKeys.all,
            'tasks',
            applicationId ?? 'all',
        ] as const,
    needsText: () =>
        [
            ...agendaKeys.all,
            'needs-text',
        ] as const,
    settings: () =>
        [
            ...agendaKeys.all,
            'settings',
        ] as const,
}

export const agendaQueries = {
    today: (api: ApiClient) =>
        queryOptions({
            queryKey: agendaKeys.today(),
            queryFn: ({ signal }) => agendaApi.today(api, signal),
        }),
    funnel: (api: ApiClient) =>
        queryOptions({
            queryKey: agendaKeys.funnel(),
            queryFn: ({ signal }) => agendaApi.funnel(api, signal),
        }),
    interviews: (api: ApiClient, applicationId?: string) =>
        queryOptions({
            queryKey: agendaKeys.interviews(applicationId),
            queryFn: ({ signal }) =>
                agendaApi.interviews(
                    api,
                    applicationId
                        ? {
                              applicationId,
                          }
                        : {},
                    signal,
                ),
        }),
    tasks: (api: ApiClient, applicationId?: string) =>
        queryOptions({
            queryKey: agendaKeys.tasks(applicationId),
            queryFn: ({ signal }) =>
                agendaApi.tasks(
                    api,
                    applicationId
                        ? {
                              applicationId,
                          }
                        : {},
                    signal,
                ),
        }),
    needsText: (api: ApiClient) =>
        queryOptions({
            queryKey: agendaKeys.needsText(),
            queryFn: ({ signal }) => agendaApi.needsText(api, signal),
        }),
    settings: (api: ApiClient) =>
        queryOptions({
            queryKey: agendaKeys.settings(),
            queryFn: ({ signal }) => agendaApi.settings(api, signal),
        }),
}
