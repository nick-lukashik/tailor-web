import { describe, expect, it } from 'vitest'
import { type PoolItem } from '@/lib/api/types'
import {
    activePoolCount,
    applyPoolFilters,
    facetOf,
    poolFiltersFrom,
    poolFiltersToSearch,
    rowValue,
    sortRows,
    toggleValue,
    valuesOf,
} from './filters'

const row = (id: string, patch: Partial<PoolItem> = {}): PoolItem =>
    ({
        id,
        vacancyId: `v-${id}`,
        rawId: null,
        label: `Company ${id} — Engineer`,
        status: 'new',
        group: null,
        priority: null,
        notes: '',
        cvVariant: null,
        externalRef: null,
        sameAs: null,
        vacancy: null,
        match: null,
        imported: null,
        cv: null,
        revision: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        statusChangedAt: '2026-01-01T00:00:00.000Z',
        ...patch,
    }) as PoolItem

const ready: NonNullable<PoolItem['cv']> = {
    applicationId: 'a',
    id: 'cv1',
    version: 1,
    status: 'ready',
    pages: 2,
    title: 'Engineer',
    createdAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:01:00.000Z',
}

const match = (
    fit: 'strong' | 'partial' | 'weak',
    score: number,
    extra: Partial<NonNullable<PoolItem['match']>> = {},
) =>
    ({
        matchId: 'm',
        vacancyVersion: 1,
        profileVersion: 1,
        group: 'B',
        fit,
        score,
        baseCvCoversMusts: fit === 'strong',
        missingSkills: [],
        redFlags: [],
        finishedAt: '2026-01-02T00:00:00.000Z',
        ...extra,
    }) as NonNullable<PoolItem['match']>

const rows = [
    row('a', {
        status: 'applied',
        group: 'A',
        priority: 2,
        match: match('strong', 1),
        cvVariant: 'with_ai_only',
        createdAt: '2026-01-03T00:00:00.000Z',
    }),
    row('b', {
        group: 'B',
        priority: 1,
        match: match('partial', 0.5, {
            redFlags: [
                'office',
            ],
            missingSkills: [
                'Kafka',
            ],
        }),
        createdAt: '2026-01-05T00:00:00.000Z',
    }),
    row('c', {
        vacancyId: null,
        rawId: 'raw',
        notes: 'Ask about the on-call',
        createdAt: '2026-01-04T00:00:00.000Z',
    }),
    row('d', {
        vacancyId: null,
        sameAs: 'a',
        group: 'A',
        priority: 3,
    }),
]

describe('pool filters in the address', () => {
    it('reads known values and drops the rest', () => {
        expect(
            poolFiltersFrom(
                new URLSearchParams(
                    'status=new,oops,applied&group=A,none,Z&priority=1,none,x&sort=fit&q=%20kafka%20&cv=maybe',
                ),
            ),
        ).toEqual({
            status: [
                'new',
                'applied',
            ],
            group: [
                'A',
                'none',
            ],
            priority: [
                '1',
                'none',
            ],
            sort: 'fit',
            q: 'kafka',
        })
        expect(poolFiltersFrom(new URLSearchParams('sort=queue'))).toEqual({})
    })

    it('writes them in a fixed order and round-trips', () => {
        const filters = {
            sort: 'newest' as const,
            fit: [
                'weak',
            ],
            q: 'react',
            status: [
                'new',
            ],
        }
        const search = poolFiltersToSearch(filters)
        expect(search).toBe('?q=react&status=new&fit=weak&sort=newest')
        expect(poolFiltersFrom(new URLSearchParams(search))).toEqual(filters)
        expect(poolFiltersToSearch({})).toBe('')
    })

    it('toggles a value and drops an emptied set', () => {
        const once = toggleValue({}, 'group', 'A')
        expect(once).toEqual({
            group: [
                'A',
            ],
        })
        expect(toggleValue(once, 'group', 'A')).toEqual({})
        expect(
            activePoolCount({
                ...toggleValue(once, 'group', 'B'),
                q: 'x',
            }),
        ).toBe(3)
    })
})

describe('pool rows', () => {
    it('gives each row its value of every set', () => {
        const [a, b, c, d] = rows as [
            PoolItem,
            PoolItem,
            PoolItem,
            PoolItem,
        ]
        expect(rowValue(a, 'baseCv')).toBe('yes')
        expect(rowValue(b, 'baseCv')).toBe('no')
        expect(rowValue(c, 'baseCv')).toBe('unknown')
        expect(rowValue(b, 'flags')).toBe('yes')
        expect(rowValue(c, 'vacancy')).toBe('waiting')
        expect(rowValue(d, 'vacancy')).toBe('same')
        expect(rowValue(c, 'group')).toBe('none')
        expect(rowValue(c, 'fit')).toBe('none')
        expect(rowValue(a, 'cv')).toBe('with_ai_only')
        expect(
            rowValue(
                {
                    ...a,
                    cv: ready,
                },
                'hasCv',
            ),
        ).toBe('yes')
        expect(rowValue(a, 'hasCv')).toBe('no')
    })

    it('reads and filters by a ready CV', () => {
        expect(poolFiltersFrom(new URLSearchParams('hasCv=yes,maybe'))).toEqual({
            hasCv: [
                'yes',
            ],
        })
        const [a, b] = rows as [
            PoolItem,
            PoolItem,
        ]
        const withCv: PoolItem[] = [
            {
                ...a,
                cv: ready,
            },
            {
                ...a,
                id: 'moving',
                cv: {
                    ...ready,
                    status: 'composing',
                },
            },
            b,
        ]
        expect(
            applyPoolFilters(withCv, {
                hasCv: [
                    'yes',
                ],
            }).map(row => row.id),
        ).toEqual([
            a.id,
        ])
        expect(
            applyPoolFilters(withCv, {
                hasCv: [
                    'no',
                ],
            }).map(row => row.id),
        ).toEqual([
            'moving',
            b.id,
        ])
    })

    it('filters by every set and by words in the label, notes and skills', () => {
        expect(
            applyPoolFilters(rows, {
                group: [
                    'A',
                ],
            }).map(item => item.id),
        ).toEqual([
            'a',
            'd',
        ])
        expect(
            applyPoolFilters(rows, {
                q: 'on-call',
            }).map(item => item.id),
        ).toEqual([
            'c',
        ])
        expect(
            applyPoolFilters(rows, {
                q: 'kafka',
            }).map(item => item.id),
        ).toEqual([
            'b',
        ])
        expect(
            applyPoolFilters(rows, {
                flags: [
                    'no',
                ],
                fit: [
                    'none',
                ],
            }).map(item => item.id),
        ).toEqual([
            'c',
            'd',
        ])
    })

    it('counts a facet among what the other filters select', () => {
        const filters = {
            group: [
                'A',
            ],
            status: [
                'new',
            ],
        }
        // Status counted among group A, whatever status is chosen.
        expect(Object.fromEntries(facetOf(rows, filters, 'status'))).toEqual({
            applied: 1,
            new: 1,
        })
        // Group counted among the new ones.
        expect(Object.fromEntries(facetOf(rows, filters, 'group'))).toEqual({
            B: 1,
            none: 1,
            A: 1,
        })
    })

    it('offers the priorities the rows have, then "none"', () => {
        expect(valuesOf(rows, 'priority')).toEqual([
            '1',
            '2',
            '3',
            'none',
        ])
        expect(valuesOf([], 'priority')).toEqual([])
        expect(valuesOf(rows, 'group')).toEqual([
            'A',
            'B',
            'C',
            'D',
            'none',
        ])
    })

    it('sorts by queue, priority, newest and fit', () => {
        const ids = (sort: Parameters<typeof sortRows>[1]) => sortRows(rows, sort).map(item => item.id)
        expect(ids('queue')).toEqual([
            'a',
            'b',
            'c',
            'd',
        ])
        expect(ids('priority')).toEqual([
            'b',
            'a',
            'd',
            'c',
        ])
        expect(ids('newest')).toEqual([
            'b',
            'c',
            'a',
            'd',
        ])
        expect(ids('fit')).toEqual([
            'a',
            'b',
            'c',
            'd',
        ])
    })
})
