import { describe, expect, it, test } from 'vitest'
import { activeCount, filtersFrom, filtersToSearch, listOf, set, toggle } from './filters'

describe('filters in the address', () => {
    it('reads the known filters and drops what the API would refuse', () => {
        const params = new URLSearchParams(
            'q=%20payments%20&state=gone&kind=general&role=backend,ai&aiRequirements=maybe&duplicates=false&other=1',
        )
        expect(filtersFrom(params)).toEqual({
            q: 'payments',
            kind: 'general',
            role: 'backend,ai',
            duplicates: 'false',
        })
    })

    it('leaves out the default state and overlong text', () => {
        expect(filtersFrom(new URLSearchParams('state=open'))).toEqual({})
        expect(filtersFrom(new URLSearchParams(`q=${'a'.repeat(201)}`))).toEqual({})
        expect(filtersFrom(new URLSearchParams('state=closed'))).toEqual({
            state: 'closed',
        })
    })

    it('writes the same filters as the same address, in a fixed order', () => {
        expect(
            filtersToSearch({
                tags: 'b2b',
                q: 'react',
                role: 'frontend',
            }),
        ).toBe('?q=react&role=frontend&tags=b2b')
        expect(filtersToSearch({})).toBe('')
    })

    it('round-trips through the address', () => {
        const filters = {
            q: 'node & postgres',
            remote: 'remote,hybrid',
            aiRequirements: 'true',
        } as const
        expect(filtersFrom(new URLSearchParams(filtersToSearch(filters)))).toEqual(filters)
    })
})

describe('changing filters', () => {
    test.for([
        [
            '',
            [],
        ],
        [
            'a, b,,c ',
            [
                'a',
                'b',
                'c',
            ],
        ],
    ] as const)('lists %j', ([value, list]) => {
        expect(listOf(value)).toEqual(list)
    })

    it('toggles a value in a set and drops an emptied set', () => {
        const once = toggle({}, 'role', 'ai')
        expect(once).toEqual({
            role: 'ai',
        })
        const twice = toggle(once, 'role', 'backend')
        expect(twice).toEqual({
            role: 'ai,backend',
        })
        expect(toggle(toggle(twice, 'role', 'ai'), 'role', 'backend')).toEqual({})
    })

    it('sets one value, and an empty or default one leaves the address', () => {
        expect(
            set(
                {
                    q: 'x',
                },
                'q',
                '',
            ),
        ).toEqual({})
        expect(set({}, 'state', 'open')).toEqual({})
        expect(set({}, 'location', 'Berlin')).toEqual({
            location: 'Berlin',
        })
    })

    it('counts each value of a set as a filter', () => {
        expect(
            activeCount({
                role: 'ai,backend',
                q: 'x',
                state: 'closed',
            }),
        ).toBe(4)
        expect(activeCount({})).toBe(0)
    })
})
