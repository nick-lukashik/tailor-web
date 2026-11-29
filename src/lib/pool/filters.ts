import { type ApplicationStatus, type PoolItem } from '@/lib/api/types'
import { staleParts } from './rebuild'

/**
 * The pool's filters, sorting and counts. The whole pool is read once (a person's pool is
 * hundreds of rows, not thousands) and narrowed here: the API filters by status, group,
 * fit and text only, and has no counts per value. Every filter lives in the address
 * (`/pool?status=new,applied&group=A&sort=fit`), comma lists for sets.
 */

export const STATUSES = [
    'new',
    'to_apply',
    'applied',
    'hr',
    'tech',
    'final',
    'offer',
    'rejected',
    'ghosted',
    'skipped',
] as const satisfies readonly ApplicationStatus[]

/** A set filter: the values a row has for it. */
export const SET_KEYS = [
    'status',
    'group',
    'priority',
    'fit',
    'baseCv',
    'flags',
    'hasCv',
    'stale',
    'vacancy',
] as const
export type SetKey = (typeof SET_KEYS)[number]

export const SORTS = [
    'queue',
    'priority',
    'newest',
    'fit',
] as const
export type PoolSort = (typeof SORTS)[number]

export type PoolFilters = Partial<Record<SetKey, string[]>> & {
    q?: string
    sort?: PoolSort
}

/** Fixed values of each set, in the order they are offered; `priority` comes from the rows. */
export const VALUES: Record<Exclude<SetKey, 'priority'>, readonly string[]> = {
    status: STATUSES,
    group: [
        'A',
        'B',
        'C',
        'D',
        'none',
    ],
    fit: [
        'strong',
        'partial',
        'weak',
        'none',
    ],
    baseCv: [
        'yes',
        'no',
        'unknown',
    ],
    flags: [
        'yes',
        'check',
        'no',
    ],
    hasCv: [
        'yes',
        'no',
    ],
    stale: [
        'yes',
        'no',
    ],
    vacancy: [
        'ready',
        'waiting',
        'same',
    ],
}

/**
 * The generator's flags: `check` is something to ask before applying, not a reason against;
 * every other kind (office, location, salary, profession, language, other) is a red flag.
 */
export const redFlagsOf = (row: PoolItem) => (row.match?.redFlags ?? []).filter(kind => kind !== 'check')
export const checksOf = (row: PoolItem) => (row.match?.redFlags ?? []).filter(kind => kind === 'check')

/** The value a row has for a set filter. */
export function rowValue(row: PoolItem, key: SetKey): string {
    switch (key) {
        case 'status':
            return row.status
        case 'group':
            return row.group ?? 'none'
        case 'priority':
            return row.priority === null ? 'none' : String(row.priority)
        case 'fit':
            return row.match?.fit ?? 'none'
        case 'baseCv':
            return row.match ? (row.match.baseCvCoversMusts ? 'yes' : 'no') : 'unknown'
        case 'flags':
            return redFlagsOf(row).length > 0 ? 'yes' : checksOf(row).length > 0 ? 'check' : 'no'
        case 'hasCv':
            // The row's newest CV version: "has a CV" once it is ready.
            return row.cv?.status === 'ready' ? 'yes' : 'no'
        case 'stale':
            // Built by older rules than today's (D-175): any part of it.
            return staleParts(row.stale).length > 0 ? 'yes' : 'no'
        case 'vacancy':
            return row.sameAs ? 'same' : row.vacancyId ? 'ready' : 'waiting'
    }
}

const textOf = (row: PoolItem) =>
    [
        row.label,
        row.vacancy?.title,
        row.vacancy?.company,
        row.vacancy?.primaryTech,
        row.vacancy?.location,
        row.notes,
        ...(row.vacancy?.technologies ?? []),
        ...(row.match?.missingSkills ?? []),
    ]
        .filter(Boolean)
        .join('\n')
        .toLowerCase()

const list = (value: string | null) =>
    (value ?? '')
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)

type Params = {
    get(name: string): string | null
}

/** The filters of an address; unknown values are left out. */
export function poolFiltersFrom(params: Params): PoolFilters {
    const filters: PoolFilters = {}
    for (const key of SET_KEYS) {
        const values = list(params.get(key)).filter(value =>
            key === 'priority' ? value === 'none' || /^\d{1,3}$/.test(value) : VALUES[key].includes(value),
        )
        if (values.length)
            filters[key] = [
                ...new Set(values),
            ]
    }
    const q = params.get('q')?.trim()
    if (q) filters.q = q.slice(0, 200)
    const sort = params.get('sort')
    if (sort && sort !== 'queue' && (SORTS as readonly string[]).includes(sort)) filters.sort = sort as PoolSort
    return filters
}

/** The query string of the filters, keys in a fixed order. */
export function poolFiltersToSearch(filters: PoolFilters): string {
    const params = new URLSearchParams()
    if (filters.q) params.set('q', filters.q)
    for (const key of SET_KEYS) {
        const values = filters[key]
        if (values?.length) params.set(key, values.join(','))
    }
    if (filters.sort && filters.sort !== 'queue') params.set('sort', filters.sort)
    const text = params.toString()
    return text ? `?${text}` : ''
}

/** The filters with `value` added to or taken from the set `key`. */
export function toggleValue(filters: PoolFilters, key: SetKey, value: string): PoolFilters {
    const current = filters[key] ?? []
    const next = current.includes(value)
        ? current.filter(item => item !== value)
        : [
              ...current,
              value,
          ]
    const result = {
        ...filters,
    }
    if (next.length) result[key] = next
    else delete result[key]
    return result
}

/** How many filters are set (each value of a set counts), for the "Filters · 3" of a narrow screen. */
export const activePoolCount = (filters: PoolFilters) =>
    SET_KEYS.reduce((count, key) => count + (filters[key]?.length ?? 0), filters.q ? 1 : 0)

/** Whether a row passes every filter but `except` (the facet being counted). */
function passes(row: PoolItem, filters: PoolFilters, except?: SetKey): boolean {
    for (const key of SET_KEYS) {
        if (key === except) continue
        const values = filters[key]
        if (values?.length && !values.includes(rowValue(row, key))) return false
    }
    if (filters.q) {
        const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean)
        const text = textOf(row)
        if (!words.every(word => text.includes(word))) return false
    }
    return true
}

/** The rows that pass the filters, in the chosen order. */
export function applyPoolFilters(rows: PoolItem[], filters: PoolFilters): PoolItem[] {
    return sortRows(
        rows.filter(row => passes(row, filters)),
        filters.sort ?? 'queue',
    )
}

/** Counts of each value of a set among the rows the other filters select: a facet. */
export function facetOf(rows: PoolItem[], filters: PoolFilters, key: SetKey): Map<string, number> {
    const counts = new Map<string, number>()
    for (const row of rows) {
        if (!passes(row, filters, key)) continue
        const value = rowValue(row, key)
        counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    return counts
}

/** The values offered for a set: the fixed ones, or the priorities the rows have, in order. */
export function valuesOf(rows: PoolItem[], key: SetKey): string[] {
    if (key !== 'priority')
        return [
            ...VALUES[key],
        ]
    const numbers = [
        ...new Set(
            rows.flatMap(row =>
                row.priority === null
                    ? []
                    : [
                          row.priority,
                      ],
            ),
        ),
    ].sort((a, b) => a - b)
    return [
        ...numbers.map(String),
        ...(rows.some(row => row.priority === null)
            ? [
                  'none',
              ]
            : []),
    ]
}

const GROUP_ORDER = 'ABCD'
const last = Number.POSITIVE_INFINITY

/**
 * `queue` keeps the API's order (group A first, then priority, then the oldest); `priority`
 * puts priority first, then the group; `newest` the latest added; `fit` the best score.
 */
export function sortRows(rows: PoolItem[], sort: PoolSort): PoolItem[] {
    const order = new Map(
        rows.map((row, index) => [
            row.id,
            index,
        ]),
    )
    const byQueue = (a: PoolItem, b: PoolItem) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)
    const group = (row: PoolItem) => (row.group ? GROUP_ORDER.indexOf(row.group) : last)
    const copy = [
        ...rows,
    ]
    switch (sort) {
        case 'queue':
            return copy
        case 'priority':
            return copy.sort(
                (a, b) => (a.priority ?? last) - (b.priority ?? last) || group(a) - group(b) || byQueue(a, b),
            )
        case 'newest':
            return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || byQueue(a, b))
        case 'fit':
            return copy.sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1) || byQueue(a, b))
    }
}
