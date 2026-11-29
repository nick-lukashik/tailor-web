'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, RotateCwIcon, SlidersHorizontalIcon, TriangleAlertIcon } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { cvMoving, poolApi, poolKeys, poolQueries } from '@/lib/api/pool'
import { type ApplicationStatus, type CvSummary, type PoolItem, type RebuildResult } from '@/lib/api/types'
import {
    activePoolCount,
    applyPoolFilters,
    checksOf,
    facetOf,
    type PoolFilters,
    type PoolSort,
    poolFiltersFrom,
    poolFiltersToSearch,
    redFlagsOf,
    type SetKey,
    SORTS,
    STATUSES,
    toggleValue,
    valuesOf,
} from '@/lib/pool/filters'
import { batches, REBUILD_PARTS, rebuildable, summarize } from '@/lib/pool/rebuild'
import { cn } from '@/lib/utils'
import { usePlace } from '../../vacancies/_components/vacancy-facts'
import { FitBadge, GroupBadge, StatusBadge } from './pool-badges'
import { ReadinessBadges } from './readiness'
import { StaleBadge, useRebuildLines } from './stale'

const SEARCH_DELAY_MS = 350
/** Rows shown before "Show more". */
const PAGE = 50
/** CVs asked for at once by a bulk "Make CVs". */
const CV_PARALLEL = 2
/** Status changes sent at once by a bulk change. */
const BULK_PARALLEL = 4

const selectClass =
    'w-full [&_select]:h-11 [&_select]:truncate [&_select]:pr-9 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm'
const toggleClass =
    'inline-flex min-h-9 items-center gap-2 border border-line px-2.5 text-xs text-soft outline-none hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background pointer-coarse:min-h-11'

/** New filters into the address, in place: `useSearchParams` follows it. */
function apply(next: PoolFilters, how: 'push' | 'replace' = 'push') {
    const url = `${window.location.pathname}${poolFiltersToSearch(next)}`
    if (how === 'push') window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
}

const PANEL_KEYS = [
    'group',
    'priority',
    'fit',
    'baseCv',
    'flags',
    'hasCv',
    'stale',
    'vacancy',
] as const satisfies readonly SetKey[]

/**
 * The person's pool: counts per status on top, filters beside the list (each counted among
 * what the others select), sorting, and a bulk status change for the rows ticked. The whole
 * pool is read once; filters, counts and order are worked out here and kept in the address.
 */
export function PoolScreen() {
    const t = useTranslations('pool')
    const params = useSearchParams()
    const filters = poolFiltersFrom(params)
    const search = poolFiltersToSearch(filters)
    const id = useId()
    const queryClient = useQueryClient()
    const pool = useQuery(poolQueries.entire(browserApi))
    const all = pool.data?.items ?? []
    const rows = applyPoolFilters(all, filters)

    // Typing settles into the address after a pause; the address (Back, a reset) settles into the field.
    const q = filters.q ?? ''
    const [text, setText] = useState(q)
    const [seenQ, setSeenQ] = useState(q)
    if (q !== seenQ) {
        setSeenQ(q)
        if (q !== text.trim()) setText(q)
    }
    useEffect(() => {
        const trimmed = text.trim()
        if (trimmed === q) return
        const timer = setTimeout(() => {
            const current = poolFiltersFrom(new URLSearchParams(window.location.search))
            apply(
                {
                    ...current,
                    q: trimmed || undefined,
                },
                'replace',
            )
        }, SEARCH_DELAY_MS)
        return () => clearTimeout(timer)
    }, [
        text,
        q,
    ])

    // A new set of filters starts from the first page; the ticks stay only on rows still shown.
    const [limit, setLimit] = useState(PAGE)
    const [seenSearch, setSeenSearch] = useState(search)
    if (search !== seenSearch) {
        setSeenSearch(search)
        setLimit(PAGE)
    }
    const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
    const visible = rows.slice(0, limit)
    const selected = rows.filter(row => ticked.has(row.id))

    const statusCounts = facetOf(all, filters, 'status')
    const active = activePoolCount(filters)

    const panel = () => (
        <div className="grid content-start gap-6">
            {PANEL_KEYS.map(key => {
                const counts = facetOf(all, filters, key)
                const values = valuesOf(all, key)
                const chosen = filters[key] ?? []
                return (
                    <fieldset
                        key={key}
                        className="grid gap-2"
                    >
                        <legend className="label mb-2 text-muted-foreground">{t(`filters.${key}`)}</legend>
                        <div className="flex flex-wrap gap-1.5">
                            {values.map(value => (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={chosen.includes(value)}
                                    onClick={() => apply(toggleValue(filters, key, value))}
                                    className={cn(
                                        toggleClass,
                                        !counts.get(value) && !chosen.includes(value) && 'opacity-60',
                                    )}
                                >
                                    <span>{valueLabel(t, key, value)}</span>
                                    <span className="tabular-nums opacity-70">{counts.get(value) ?? 0}</span>
                                </button>
                            ))}
                        </div>
                    </fieldset>
                )
            })}
            {active > 0 && (
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        setText('')
                        apply({
                            sort: filters.sort,
                        })
                    }}
                    className="h-11"
                >
                    {t('filters.reset')}
                </Button>
            )}
        </div>
    )

    const bulk = useMutation({
        mutationKey: [
            ...poolKeys.all,
            'bulk',
        ],
        mutationFn: async ({ targets, status }: { targets: PoolItem[]; status: ApplicationStatus }) => {
            const queue = targets.filter(row => row.status !== status)
            const failed: PoolItem[] = []
            let done = 0
            const worker = async () => {
                for (let row = queue.shift(); row; row = queue.shift()) {
                    try {
                        await poolApi.update(browserApi, row.id, {
                            status,
                            baseRevision: row.revision,
                        })
                        done += 1
                    } catch {
                        failed.push(row)
                    }
                }
            }
            await Promise.all(
                Array.from(
                    {
                        length: BULK_PARALLEL,
                    },
                    worker,
                ),
            )
            return {
                done,
                failed,
            }
        },
        onSuccess: ({ done, failed }, { status }) => {
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
            setTicked(new Set(failed.map(row => row.id)))
            if (failed.length === 0)
                toast.success(
                    t('bulk.done', {
                        count: done,
                        status: t(`statuses.${status}`),
                    }),
                )
            else
                toast.error(
                    t('bulk.partly', {
                        done,
                        failed: failed.length,
                    }),
                )
        },
    })
    const [bulkStatus, setBulkStatus] = useState<ApplicationStatus>('to_apply')

    const makeCvs = useMutation({
        mutationKey: [
            ...poolKeys.all,
            'bulk-cv',
        ],
        mutationFn: async (targets: PoolItem[]) => {
            // Only rows with a vacancy and a finished match can have a CV; the rest are said, not sent.
            const queue = targets.filter(row => row.vacancyId && row.match)
            const skipped = targets.length - queue.length
            const started: string[] = []
            let failed = 0
            // Two at a time: the generator queues the rest itself (its PDF tool has two build slots).
            const worker = async () => {
                for (let row = queue.shift(); row; row = queue.shift()) {
                    try {
                        await poolApi.generateCv(browserApi, row.id)
                        started.push(row.id)
                    } catch {
                        failed += 1
                    }
                }
            }
            await Promise.all(
                Array.from(
                    {
                        length: CV_PARALLEL,
                    },
                    worker,
                ),
            )
            return {
                started,
                skipped,
                failed,
            }
        },
        onSuccess: ({ skipped, started, failed }) => {
            // The rows carry their newest CV: the pool is read again and follows them (see `entire`).
            void queryClient.invalidateQueries({
                queryKey: poolKeys.entire(),
            })
            const message = t('bulk.cvStarted', {
                count: started.length,
                skipped,
                failed,
            })
            if (failed > 0) toast.error(message)
            else toast.success(message)
        },
    })

    // Rebuild of the ticked rows by today's rules (D-175): the gateway skips sent ones and says so.
    const rebuildLines = useRebuildLines()
    const [rebuildSaid, setRebuildSaid] = useState<string[] | null>(null)
    const rebuild = useMutation({
        mutationKey: [
            ...poolKeys.all,
            'rebuild',
        ],
        mutationFn: async (targets: PoolItem[]) => {
            const results: RebuildResult[] = []
            for (const ids of batches(targets.map(row => row.id)))
                results.push(
                    await poolApi.rebuild(browserApi, {
                        applicationIds: ids,
                        parts: [
                            ...REBUILD_PARTS,
                        ],
                        onlyStale: true,
                    }),
                )
            return summarize(results)
        },
        onSuccess: summary => {
            const said = rebuildLines(summary)
            setRebuildSaid(said)
            if (summary.failed.length > 0) toast.error(said.join(' '))
            else toast.success(said.join(' '))
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
        },
        onError: () => toast.error(t('rebuild.error')),
    })

    if (pool.isPending)
        return (
            <div className="grid gap-3">
                <p
                    role="status"
                    className="label text-muted-foreground"
                >
                    {t('list.loading')}
                </p>
                {[
                    0,
                    1,
                    2,
                    3,
                ].map(key => (
                    <Skeleton
                        key={key}
                        className="h-20"
                    />
                ))}
            </div>
        )
    if (pool.isError)
        return (
            <div
                role="alert"
                className="grid justify-items-start gap-3 border border-destructive p-4"
            >
                <p>{t('list.failed')}</p>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => pool.refetch()}
                >
                    {t('list.retry')}
                </Button>
            </div>
        )
    if (all.length === 0)
        return (
            <div className="grid justify-items-start gap-3 border border-dashed border-line p-5">
                <p className="text-sm">{t('list.empty')}</p>
                <div className="flex flex-wrap gap-2">
                    <Button
                        asChild
                        size="sm"
                    >
                        <Link href="/vacancies">{t('list.toBase')}</Link>
                    </Button>
                </div>
            </div>
        )

    const allTicked = visible.length > 0 && visible.every(row => ticked.has(row.id))
    return (
        <div className="grid gap-6">
            <nav
                aria-label={t('filters.status')}
                // One row that scrolls sideways on a phone, so the list starts on the first screen.
                className="-mx-4 flex gap-1.5 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&>button]:shrink-0 [&>button]:whitespace-nowrap"
            >
                <button
                    type="button"
                    aria-pressed={!filters.status?.length}
                    onClick={() => {
                        const { status: _status, ...rest } = filters
                        apply(rest)
                    }}
                    className={toggleClass}
                >
                    <span>{t('statusAll')}</span>
                    <span className="tabular-nums opacity-70">
                        {[
                            ...statusCounts.values(),
                        ].reduce((sum, count) => sum + count, 0)}
                    </span>
                </button>
                {STATUSES.map(status => (
                    <button
                        key={status}
                        type="button"
                        aria-pressed={filters.status?.includes(status) ?? false}
                        onClick={() => apply(toggleValue(filters, 'status', status))}
                        className={cn(
                            toggleClass,
                            !statusCounts.get(status) && !filters.status?.includes(status) && 'text-muted-foreground',
                        )}
                    >
                        <span>{t(`statuses.${status}`)}</span>
                        <span className="tabular-nums opacity-70">{statusCounts.get(status) ?? 0}</span>
                    </button>
                ))}
            </nav>
            <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
                <aside
                    aria-label={t('filters.label')}
                    className="hidden lg:side-panel lg:sticky lg:top-24 lg:block lg:self-start"
                >
                    {panel()}
                </aside>
                <div className="grid min-w-0 content-start gap-4">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_17rem]">
                        <div>
                            <label
                                htmlFor={`${id}-q`}
                                className="sr-only"
                            >
                                {t('filters.search')}
                            </label>
                            <Input
                                id={`${id}-q`}
                                type="search"
                                name="q"
                                value={text}
                                maxLength={200}
                                placeholder={t('filters.searchPlaceholder')}
                                autoComplete="off"
                                onChange={event => setText(event.target.value)}
                                className="h-11 text-base md:text-sm"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <label
                                htmlFor={`${id}-sort`}
                                className="label shrink-0 text-muted-foreground"
                            >
                                {t('sort.label')}
                            </label>
                            <NativeSelect
                                id={`${id}-sort`}
                                value={filters.sort ?? 'queue'}
                                onChange={event =>
                                    apply({
                                        ...filters,
                                        sort: event.target.value as PoolSort,
                                    })
                                }
                                className={selectClass}
                            >
                                {SORTS.map(sort => (
                                    <NativeSelectOption
                                        key={sort}
                                        value={sort}
                                    >
                                        {t(`sort.${sort}`)}
                                    </NativeSelectOption>
                                ))}
                            </NativeSelect>
                        </div>
                    </div>
                    <details className="group border border-line lg:hidden">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 px-4 text-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                            <SlidersHorizontalIcon
                                aria-hidden="true"
                                className="size-4"
                            />
                            {t('filters.label')}
                            {active > 0 && <Badge variant="default">{active}</Badge>}
                        </summary>
                        <div className="border-t border-line p-4">{panel()}</div>
                    </details>
                    {pool.data?.unavailable.includes('generator') && (
                        <p className="border border-warn px-4 py-3 text-sm text-soft">{t('cv.unavailable')}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p
                            role="status"
                            className="label text-muted-foreground"
                        >
                            {t('list.shown', {
                                shown: rows.length,
                                total: all.length,
                            })}
                        </p>
                        {visible.length > 0 && (
                            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-muted-foreground">
                                <input
                                    type="checkbox"
                                    checked={allTicked}
                                    onChange={() =>
                                        setTicked(previous => {
                                            const next = new Set(previous)
                                            for (const row of visible)
                                                if (allTicked) next.delete(row.id)
                                                else next.add(row.id)
                                            return next
                                        })
                                    }
                                    className="size-4 accent-foreground"
                                />
                                {t('bulk.all', {
                                    count: visible.length,
                                })}
                            </label>
                        )}
                    </div>
                    {rebuildSaid && (
                        <section
                            aria-label={t('rebuild.resultLabel')}
                            className="flex flex-wrap items-start justify-between gap-3 border border-warn/40 bg-warn-soft px-4 py-3"
                        >
                            <div
                                role="status"
                                className="grid gap-0.5 text-sm"
                            >
                                {rebuildSaid.map(line => (
                                    <p key={line}>{line}</p>
                                ))}
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setRebuildSaid(null)}
                                className="h-11"
                            >
                                {t('rebuild.dismiss')}
                            </Button>
                        </section>
                    )}
                    {rows.length === 0 ? (
                        <div className="grid justify-items-start gap-3 border border-dashed border-line p-5">
                            <p className="text-sm">{t('list.nothingFound')}</p>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setText('')
                                    apply({})
                                }}
                            >
                                {t('filters.reset')}
                            </Button>
                        </div>
                    ) : (
                        <ul
                            aria-label={t('listLabel')}
                            className="border border-foreground"
                        >
                            {visible.map(row => (
                                <PoolRow
                                    key={row.id}
                                    row={row}
                                    ticked={ticked.has(row.id)}
                                    onTick={() =>
                                        setTicked(previous => {
                                            const next = new Set(previous)
                                            if (next.has(row.id)) next.delete(row.id)
                                            else next.add(row.id)
                                            return next
                                        })
                                    }
                                />
                            ))}
                        </ul>
                    )}
                    {rows.length > limit && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setLimit(value => value + PAGE)}
                            className="justify-self-center"
                        >
                            {t('list.more', {
                                count: Math.min(PAGE, rows.length - limit),
                            })}
                        </Button>
                    )}
                </div>
            </div>
            {selected.length > 0 && (
                <section
                    aria-label={t('bulk.label')}
                    className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center gap-3 border-t border-foreground bg-background px-4 py-3 sm:mx-0 sm:border"
                >
                    <p
                        role="status"
                        className="text-sm"
                    >
                        {t('bulk.selected', {
                            count: selected.length,
                        })}
                    </p>
                    <label
                        htmlFor={`${id}-bulk`}
                        className="label text-muted-foreground"
                    >
                        {t('bulk.status')}
                    </label>
                    <NativeSelect
                        id={`${id}-bulk`}
                        value={bulkStatus}
                        onChange={event => setBulkStatus(event.target.value as ApplicationStatus)}
                        className="w-48 [&_select]:h-11 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm"
                    >
                        {STATUSES.map(status => (
                            <NativeSelectOption
                                key={status}
                                value={status}
                            >
                                {t(`statuses.${status}`)}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                    <Button
                        type="button"
                        size="sm"
                        disabled={bulk.isPending}
                        aria-busy={bulk.isPending || undefined}
                        onClick={() =>
                            bulk.mutate({
                                targets: selected,
                                status: bulkStatus,
                            })
                        }
                        className="h-11"
                    >
                        {bulk.isPending && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('bulk.apply')}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={makeCvs.isPending}
                        aria-busy={makeCvs.isPending || undefined}
                        onClick={() => makeCvs.mutate(selected)}
                        className="h-11"
                    >
                        {makeCvs.isPending && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('bulk.makeCvs', {
                            count: selected.filter(row => row.vacancyId && row.match).length,
                        })}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={rebuild.isPending}
                        aria-busy={rebuild.isPending || undefined}
                        onClick={() => rebuild.mutate(selected)}
                        className="h-11"
                    >
                        {rebuild.isPending ? (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        ) : (
                            <RotateCwIcon aria-hidden="true" />
                        )}
                        {t('rebuild.bulk', {
                            // Sent rows and rows with nothing stale are sent too: the gateway says why it skips them.
                            count: selected.filter(rebuildable).length,
                        })}
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setTicked(new Set())}
                        className="h-11"
                    >
                        {t('bulk.clear')}
                    </Button>
                </section>
            )}
        </div>
    )
}

type Translate = ReturnType<typeof useTranslations<'pool'>>

/** A value of a set filter in words. */
function valueLabel(t: Translate, key: SetKey, value: string): string {
    switch (key) {
        case 'status':
            return t(`statuses.${value as ApplicationStatus}`)
        case 'group':
            return value === 'none' ? t('groups.none') : value
        case 'priority':
            return value === 'none'
                ? t('priorities.none')
                : t('priorities.value', {
                      priority: value,
                  })
        case 'fit':
            return t(`fits.${value as 'strong'}`)
        case 'baseCv':
            return t(`baseCvs.${value as 'yes'}`)
        case 'flags':
            return t(`flagsFilter.${value as 'yes'}`)
        case 'hasCv':
            return t(`hasCvs.${value as 'yes'}`)
        case 'stale':
            return t(`staleValues.${value as 'yes'}`)
        case 'vacancy':
            return t(`vacancyStates.${value as 'ready'}`)
    }
}

/** The newest CV version of a row: its stage while it moves, then ready or failed. */
function CvState({ cv }: { cv: CvSummary }) {
    const t = useTranslations('pool.cv')
    const moving = cvMoving(cv)
    return (
        <Badge variant={cv.status === 'ready' ? 'ok' : cv.status === 'failed' ? 'danger' : 'info'}>
            {moving && (
                <Loader2Icon
                    aria-hidden="true"
                    className="animate-spin motion-reduce:animate-none"
                />
            )}
            {t('rowState', {
                version: cv.version,
                status: t(`statuses.${cv.status}`),
            })}
        </Badge>
    )
}

function PoolRow({ row, ticked, onTick }: { row: PoolItem; ticked: boolean; onTick: () => void }) {
    const t = useTranslations('pool')
    const format = useFormatter()
    const place = usePlace()
    const title = row.vacancy?.title ?? row.label ?? t('list.untitled')
    const flags = redFlagsOf(row).length
    const checks = checksOf(row).length
    return (
        <li
            className={cn(
                'grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2 border-t border-line py-3.5 pr-4 first:border-t-0 sm:grid-cols-[2.75rem_minmax(0,1fr)_auto]',
                ticked && 'bg-secondary',
            )}
        >
            <label className="flex size-11 cursor-pointer items-start justify-center pt-1">
                <input
                    type="checkbox"
                    checked={ticked}
                    onChange={onTick}
                    className="size-4 accent-foreground"
                />
                <span className="sr-only">
                    {t('bulk.tick', {
                        // Titles repeat across companies: the company tells the rows apart.
                        name: row.vacancy?.company ? `${title}, ${row.vacancy.company}` : title,
                    })}
                </span>
            </label>
            <div className="grid min-w-0 gap-1.5">
                <Link
                    href={`/pool/${row.id}`}
                    className="text-[0.9375rem] font-bold underline-offset-4 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                    {title}
                </Link>
                {row.vacancy && (
                    <p className="text-xs text-muted-foreground">
                        {[
                            row.vacancy.company,
                            place(row.vacancy as Parameters<typeof place>[0]),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={row.status} />
                    <GroupBadge group={row.group} />
                    {row.priority !== null && (
                        <Badge variant="outline">
                            {t('priorities.value', {
                                priority: row.priority,
                            })}
                        </Badge>
                    )}
                    <FitBadge
                        fit={row.match?.fit ?? null}
                        score={row.match?.score}
                    />
                    {row.match && (
                        <Badge variant={row.match.baseCvCoversMusts ? 'ok' : 'outline'}>
                            {row.match.baseCvCoversMusts ? t('baseCvs.yes') : t('baseCvs.no')}
                        </Badge>
                    )}
                    {flags > 0 && (
                        <Badge variant="danger">
                            <TriangleAlertIcon aria-hidden="true" />
                            {t('flags', {
                                count: flags,
                            })}
                        </Badge>
                    )}
                    {checks > 0 && (
                        <Badge variant="warn">
                            {t('checks', {
                                count: checks,
                            })}
                        </Badge>
                    )}
                    <StaleBadge stale={row.stale} />
                    {row.sameAs && <Badge variant="secondary">{t('vacancyStates.same')}</Badge>}
                    {/* A CV being made says its stage; the readiness below says what is ready to send. */}
                    {row.cv && (!row.readiness || cvMoving(row.cv)) && <CvState cv={row.cv} />}
                    {!row.vacancyId && !row.sameAs && <Badge variant="info">{t('vacancyStates.waiting')}</Badge>}
                </div>
                {row.readiness && (
                    <ReadinessBadges
                        readiness={row.readiness}
                        name={row.vacancy?.company ? `${title}, ${row.vacancy.company}` : title}
                    />
                )}
                {row.match && row.match.missingSkills.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                        {t('missing', {
                            skills: row.match.missingSkills.slice(0, 5).join(', '),
                        })}
                    </p>
                )}
            </div>
            <p className="label col-start-2 text-muted-foreground sm:col-start-3 sm:text-right">
                {format.dateTime(new Date(row.createdAt), {
                    dateStyle: 'medium',
                })}
            </p>
        </li>
    )
}
