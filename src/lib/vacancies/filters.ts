import { type VacancyFilters } from '@/lib/api/vacancies'

/**
 * The filters of the base live in the address (`/vacancies?role=backend,ai&q=payments`):
 * a reload, Back and a shared link keep them. The same names and comma lists as the API,
 * so the address is the query as it is sent.
 */
export const FILTER_KEYS = [
    'q',
    'state',
    'kind',
    'role',
    'primaryTech',
    'tags',
    'remote',
    'location',
    'aiRequirements',
    'duplicates',
] as const satisfies readonly (keyof VacancyFilters)[]

export type FilterKey = (typeof FILTER_KEYS)[number]

/** Filters that hold a set (comma list in the address). */
export const LIST_KEYS = [
    'role',
    'primaryTech',
    'tags',
    'remote',
] as const satisfies readonly FilterKey[]
export type ListKey = (typeof LIST_KEYS)[number]

const STATES = [
    'open',
    'closed',
    'all',
]
const KINDS = [
    'general',
    'specific',
]
const BOOLEANS = [
    'true',
    'false',
]
const MAX = {
    q: 200,
    location: 100,
    primaryTech: 200,
    tags: 400,
} as Partial<Record<FilterKey, number>>

type Params = {
    get(name: string): string | null
}

/** The filters of an address; what the API would refuse (an unknown state, an overlong text) is left out. */
export function filtersFrom(params: Params): VacancyFilters {
    const filters: Record<string, string> = {}
    for (const key of FILTER_KEYS) {
        const raw = params.get(key)?.trim()
        if (!raw) continue
        if (key === 'state' && !STATES.includes(raw)) continue
        if (key === 'kind' && !KINDS.includes(raw)) continue
        if ((key === 'aiRequirements' || key === 'duplicates') && !BOOLEANS.includes(raw)) continue
        const max = MAX[key]
        if (max !== undefined && raw.length > max) continue
        // `open` is the API's default: the address leaves it out.
        if (key === 'state' && raw === 'open') continue
        filters[key] = raw
    }
    return filters as VacancyFilters
}

/** The query string of a set of filters, keys in a fixed order: the same filters make the same address and cache key. */
export function filtersToSearch(filters: VacancyFilters): string {
    const params = new URLSearchParams()
    for (const key of FILTER_KEYS) {
        const value = filters[key]
        if (value !== undefined && value !== '') params.set(key, String(value))
    }
    const text = params.toString()
    return text ? `?${text}` : ''
}

export const listOf = (value: string | undefined) =>
    (value ?? '')
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)

/** The filters with `value` added to or taken from the set `key`. */
export function toggle(filters: VacancyFilters, key: ListKey, value: string): VacancyFilters {
    const current = listOf(filters[key])
    const next = current.includes(value)
        ? current.filter(item => item !== value)
        : [
              ...current,
              value,
          ]
    return set(filters, key, next.join(','))
}

/** The filters with one value set; an empty one leaves the address. */
export function set(filters: VacancyFilters, key: FilterKey, value: string | undefined): VacancyFilters {
    const next: Record<string, string> = {
        ...(filters as Record<string, string>),
    }
    if (value === undefined || value === '' || (key === 'state' && value === 'open')) delete next[key]
    else next[key] = value
    return next as VacancyFilters
}

/** How many filters are set, for the "Filters · 3" of a narrow screen. */
export const activeCount = (filters: VacancyFilters) =>
    FILTER_KEYS.reduce((count, key) => {
        const value = filters[key]
        if (value === undefined || value === '') return count
        return count + (LIST_KEYS.includes(key as ListKey) ? listOf(String(value)).length : 1)
    }, 0)
