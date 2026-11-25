import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { createApiClient } from './client'
import { type IntakeProgress, type VacancyList } from './types'
import { vacanciesApi, vacancyKeys, vacancyQueries } from './vacancies'

const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
        status: 200,
        headers: {
            'content-type': 'application/json',
        },
    })

function client(body: unknown) {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => json(body))
    return {
        fetch,
        api: createApiClient({
            baseUrl: 'http://api.example.com',
            prefix: '/api/v1',
            fetch,
        }),
    }
}

describe('vacancy queries', () => {
    it('keys every list by its filters under one prefix', () => {
        expect(
            vacancyKeys.list({
                role: 'ai',
            }),
        ).toEqual([
            ...vacancyKeys.lists(),
            {
                role: 'ai',
            },
        ])
        expect(vacancyKeys.lists().slice(0, vacancyKeys.all.length)).toEqual([
            ...vacancyKeys.all,
        ])
    })

    it('pages the list by the cursor of the last page', async () => {
        const page: VacancyList = {
            items: [],
            total: 40,
            nextCursor: 'c2',
        }
        const { api, fetch } = client(page)
        const queryClient = new QueryClient()
        const options = vacancyQueries.list(api, {
            role: 'backend,ai',
        })
        const data = await queryClient.infiniteQuery(options)
        expect(
            options.getNextPageParam(
                page,
                [
                    page,
                ],
                null,
                [
                    null,
                ],
            ),
        ).toBe('c2')
        expect(data.pages).toEqual([
            page,
        ])
        const url = new URL(String(fetch.mock.calls[0]?.[0]))
        expect(url.pathname).toBe('/api/v1/vacancies')
        expect(url.searchParams.get('role')).toBe('backend,ai')
        expect(url.searchParams.has('cursor')).toBe(false)
    })

    it('polls a run only while an item is moving', () => {
        const { api } = client({})
        const options = vacancyQueries.run(api, 'r1')
        const interval = options.refetchInterval as (query: {
            state: {
                data?: Pick<IntakeProgress, 'items'>
            }
        }) => number | false
        const progress = (...stages: string[]) => ({
            state: {
                data: {
                    items: stages.map(stage => ({
                        stage,
                    })) as IntakeProgress['items'],
                },
            },
        })
        expect(interval(progress('in_catalog', 'fetched'))).toBe(1500)
        expect(interval(progress('in_catalog', 'needs_text', 'failed', 'duplicate'))).toBe(false)
        expect(
            interval({
                state: {},
            }),
        ).toBe(false)
    })

    it('posts a text for an item that needs one', async () => {
        const { api, fetch } = client({})
        await vacanciesApi.attachText(api, 'raw-1', 'The text')
        const [url, init] = fetch.mock.calls[0] ?? []
        expect(String(url)).toBe('http://api.example.com/api/v1/vacancies/intake/items/raw-1/text')
        expect(init?.method).toBe('POST')
        expect(JSON.parse(String(init?.body))).toEqual({
            text: 'The text',
        })
    })
})
