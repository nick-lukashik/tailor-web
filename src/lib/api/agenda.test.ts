import { describe, expect, it, vi } from 'vitest'
import { agendaApi, agendaKeys } from './agenda'
import { createApiClient } from './client'
import { poolKeys } from './pool'

const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
        status: 200,
        headers: {
            'content-type': 'application/json',
        },
    })

const client = () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => json({}))
    const api = createApiClient({
        baseUrl: 'http://api.example.com',
        prefix: '/api/v1',
        fetch,
    })
    const sent = (index = 0) => {
        const [input, init] = fetch.mock.calls[index] ?? []
        const url = new URL(String(input))
        return {
            method: init?.method ?? 'GET',
            path: url.pathname,
            query: Object.fromEntries(url.searchParams),
            body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
        }
    }
    return {
        api,
        sent,
    }
}

describe('the agenda API', () => {
    it('asks for the day with room for every row', async () => {
        const { api, sent } = client()
        await agendaApi.today(api)
        expect(sent()).toMatchObject({
            method: 'GET',
            path: '/api/v1/pool/today',
            query: {
                limit: '50',
            },
        })
    })

    it('reads one application’s interviews and tasks', async () => {
        const { api, sent } = client()
        await agendaApi.interviews(api, {
            applicationId: 'a b',
        })
        await agendaApi.tasks(api, {
            status: 'todo',
        })
        expect(sent(0)).toMatchObject({
            path: '/api/v1/pool/interviews',
            query: {
                applicationId: 'a b',
                limit: '500',
            },
        })
        expect(sent(1)).toMatchObject({
            path: '/api/v1/pool/tasks',
            query: {
                status: 'todo',
                limit: '500',
            },
        })
    })

    it('writes an interview under its application and edits it by its id', async () => {
        const { api, sent } = client()
        await agendaApi.addInterview(api, 'app/1', {
            day: '2026-11-25',
            stage: 'hr',
        })
        await agendaApi.updateInterview(api, 'int-1', {
            result: 'passed',
            baseRevision: 2,
        })
        expect(sent(0)).toEqual({
            method: 'POST',
            path: '/api/v1/pool/app%2F1/interviews',
            query: {},
            body: {
                day: '2026-11-25',
                stage: 'hr',
            },
        })
        expect(sent(1)).toMatchObject({
            method: 'PATCH',
            path: '/api/v1/pool/interviews/int-1',
            body: {
                result: 'passed',
                baseRevision: 2,
            },
        })
    })

    it('sends a follow-up with its note and the settings as a patch', async () => {
        const { api, sent } = client()
        await agendaApi.followUp(api, 'app-1')
        await agendaApi.updateSettings(api, {
            followUpDays: 7,
        })
        expect(sent(0)).toMatchObject({
            method: 'POST',
            path: '/api/v1/pool/app-1/follow-up',
            body: {
                note: '',
            },
        })
        expect(sent(1)).toMatchObject({
            method: 'PATCH',
            path: '/api/v1/pool/settings',
            body: {
                followUpDays: 7,
            },
        })
    })

    it('keeps the agenda under the pool’s keys', () => {
        for (const key of [
            agendaKeys.today(),
            agendaKeys.funnel(),
            agendaKeys.interviews('a'),
            agendaKeys.tasks(),
            agendaKeys.needsText(),
            agendaKeys.settings(),
        ])
            expect(key.slice(0, poolKeys.all.length)).toEqual([
                ...poolKeys.all,
            ])
    })
})
