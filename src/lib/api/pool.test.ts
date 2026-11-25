import { describe, expect, it, test, vi } from 'vitest'
import { createApiClient } from './client'
import { coverLetterUrl, cvFileUrl, cvMoving, cvPreviewUrl, matchMoving, packMoving, poolApi, readPool } from './pool'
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
                      unavailable: [
                          'generator',
                      ],
                  })
                : json({
                      items: [
                          {
                              id: 'a',
                          },
                      ],
                      total: 2,
                      nextCursor: 'p2',
                      unavailable: [],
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
        expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('limit')).toBe('100')
        // A page whose CVs could not be read says so for the whole pool.
        expect(pool.unavailable).toEqual([
            'generator',
        ])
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

    test.for([
        [
            'queued',
            true,
        ],
        [
            'composing',
            true,
        ],
        [
            'rendering',
            true,
        ],
        [
            'ready',
            false,
        ],
        [
            'failed',
            false,
        ],
    ] as const)('follows a CV while it is %s: %s', ([status, moving]) => {
        expect(
            cvMoving({
                status,
            }),
        ).toBe(moving)
    })

    it('does not follow a CV that is not there', () => {
        expect(cvMoving(null)).toBe(false)
        expect(cvMoving(undefined)).toBe(false)
    })

    it('links the PDF of a version, inline for the preview', () => {
        expect(cvFileUrl('a/b', 'c 1')).toBe('/api/pool/a%2Fb/cvs/c%201/file')
        expect(cvFileUrl('a', 'c', true)).toBe('/api/pool/a/cvs/c/file?inline=1')
    })

    it('asks for a CV from the current match', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () =>
            json({
                id: 'cv1',
                status: 'queued',
            }),
        )
        const api = createApiClient({
            baseUrl: 'http://api.example.com',
            prefix: '/api/v1',
            fetch,
        })
        await poolApi.generateCv(api, 'app1')
        const [url, init] = fetch.mock.calls[0] ?? []
        expect(String(url)).toBe('http://api.example.com/api/v1/pool/app1/cv')
        expect(init?.method).toBe('POST')
        expect(JSON.parse(String(init?.body))).toEqual({
            matchId: null,
        })
    })

    it('links page 1 of a CV and the letter of a pack', () => {
        expect(cvPreviewUrl('a', 'c/1')).toBe('/api/pool/a/cvs/c%2F1/preview.png')
        expect(coverLetterUrl('a', 'p')).toBe('/api/pool/a/packs/p/cover-letter.pdf')
    })

    test.for([
        [
            'queued',
            true,
        ],
        [
            'writing',
            true,
        ],
        [
            'checking',
            true,
        ],
        [
            'ready',
            false,
        ],
        [
            'failed',
            false,
        ],
    ] as const)('follows a pack while it is %s: %s', ([status, moving]) => {
        expect(
            packMoving({
                status,
            }),
        ).toBe(moving)
    })

    it('follows a CV through its check too', () => {
        expect(
            cvMoving({
                status: 'checking',
            }),
        ).toBe(true)
    })
})
