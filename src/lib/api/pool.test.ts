import { describe, expect, it, vi } from 'vitest'
import { createApiClient } from './client'
import { matchMoving, readPool } from './pool'
import { type ApplicationView } from './types'

const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
        status: 200,
        headers: {
            'content-type': 'application/json',
        },
    })

describe('the pool', () => {
    it('reads every page by the cursor', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async input => {
            const url = new URL(String(input))
            return url.searchParams.get('cursor') === 'p2'
                ? json({
                      items: [
                          {
                              id: 'b',
                          },
                      ],
                      total: 2,
                      nextCursor: null,
                  })
                : json({
                      items: [
                          {
                              id: 'a',
                          },
                      ],
                      total: 2,
                      nextCursor: 'p2',
                  })
        })
        const api = createApiClient({
            baseUrl: 'http://api.example.com',
            prefix: '/api/v1',
            fetch,
        })
        const pool = await readPool(api)
        expect(pool.items.map(item => item.id)).toEqual([
            'a',
            'b',
        ])
        expect(pool.total).toBe(2)
        expect(fetch).toHaveBeenCalledTimes(2)
        expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('limit')).toBe('200')
    })

    it('follows a match only while it is queued or running', () => {
        const view = (status: string | null) =>
            ({
                matchUnderWay: status
                    ? {
                          status,
                      }
                    : null,
            }) as ApplicationView
        expect(matchMoving(view('queued'))).toBe(true)
        expect(matchMoving(view('running'))).toBe(true)
        expect(matchMoving(view('failed'))).toBe(false)
        expect(matchMoving(view(null))).toBe(false)
        expect(matchMoving(undefined)).toBe(false)
    })
})
