import { describe, expect, it } from 'vitest'
import { batches, isSent, rebuildable, staleParts, summarize } from './rebuild'

const stale = {
    vacancy: false,
    match: true,
    cv: false,
    materials: true,
}

describe('rebuild', () => {
    it('lists the stale parts in build order', () => {
        expect(staleParts(stale)).toEqual([
            'match',
            'materials',
        ])
        expect(staleParts(null)).toEqual([])
    })

    it('never offers a sent application, nor one with nothing stale', () => {
        expect(isSent('applied')).toBe(true)
        expect(isSent('skipped')).toBe(false)
        expect(
            rebuildable({
                status: 'to_apply',
                stale,
            }),
        ).toBe(true)
        expect(
            rebuildable({
                status: 'hr',
                stale,
            }),
        ).toBe(false)
        expect(
            rebuildable({
                status: 'new',
                stale: null,
            }),
        ).toBe(false)
    })

    it('cuts ids into batches the gateway takes', () => {
        const ids = Array.from(
            {
                length: 230,
            },
            (_, index) => String(index),
        )
        expect(batches(ids).map(batch => batch.length)).toEqual([
            100,
            100,
            30,
        ])
        expect(batches([])).toEqual([])
    })

    it('counts what was started, groups what waits and what failed, counts the skipped', () => {
        const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
        expect(
            summarize([
                {
                    started: [
                        {
                            applicationId: id(1),
                            parts: [
                                'match',
                            ],
                        },
                    ],
                    later: [
                        {
                            applicationId: id(1),
                            parts: [
                                'cv',
                            ],
                            after: [
                                'match',
                            ],
                        },
                    ],
                    skipped: [
                        {
                            applicationId: id(2),
                            reason: 'sent',
                        },
                    ],
                    failed: [],
                },
                {
                    started: [],
                    later: [],
                    skipped: [
                        {
                            applicationId: id(3),
                            reason: 'not_stale',
                        },
                        {
                            applicationId: id(4),
                            reason: 'sent',
                        },
                    ],
                    failed: [
                        {
                            applicationId: id(5),
                            part: 'vacancy',
                            code: 'UNAVAILABLE',
                        },
                    ],
                },
            ]),
        ).toEqual({
            started: 1,
            later: [
                {
                    parts: [
                        'cv',
                    ],
                    after: [
                        'match',
                    ],
                    count: 1,
                },
            ],
            skipped: {
                sent: 2,
                not_stale: 1,
                no_vacancy: 0,
            },
            failed: [
                {
                    part: 'vacancy',
                    code: 'UNAVAILABLE',
                    count: 1,
                },
            ],
        })
    })
})
