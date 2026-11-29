'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Loader2Icon, SlidersHorizontalIcon } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useId, useState } from 'react'
import { browserApi } from '@/lib/api/browser'
import { type VacancySummary } from '@/lib/api/types'
import { type VacancyFilters, vacancyQueries } from '@/lib/api/vacancies'
import { activeCount, filtersFrom, filtersToSearch, set } from '@/lib/vacancies/filters'
import { AddToPool } from './add-to-pool'
import { usePlace, VacancyBadges } from './vacancy-facts'
import { VacancyFiltersPanel } from './vacancy-filters'

/** Typing in the search applies after this pause. */
const SEARCH_DELAY_MS = 350

/** New filters into the address, in place: `useSearchParams` follows it, the server is not asked for a page. */
function apply(next: VacancyFilters, how: 'push' | 'replace' = 'push') {
    const url = `${window.location.pathname}${filtersToSearch(next)}`
    if (how === 'push') window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
}

/**
 * The base of vacancies: filters in the address (a reload, Back and a link keep them),
 * the list newest first, a page more on request. Changing a filter rewrites the address
 * in place (no server round trip) and the list asks the API itself.
 */
export function VacancyBase() {
    const t = useTranslations('vacancies')
    const params = useSearchParams()
    const filters = filtersFrom(params)
    const id = useId()
    const facets = useQuery(vacancyQueries.facets(browserApi, filters))
    const list = useInfiniteQuery(vacancyQueries.list(browserApi, filters))
    const [search, setSearch] = useState(filters.q ?? '')

    // Typing settles into the address after a pause; the address (Back, a reset) settles into the field.
    const q = filters.q ?? ''
    const [seenQ, setSeenQ] = useState(q)
    if (q !== seenQ) {
        setSeenQ(q)
        if (q !== search.trim()) setSearch(q)
    }
    useEffect(() => {
        const trimmed = search.trim()
        if (trimmed === q) return
        const timer = setTimeout(
            () =>
                apply(
                    set(filtersFrom(new URLSearchParams(window.location.search)), 'q', trimmed || undefined),
                    'replace',
                ),
            SEARCH_DELAY_MS,
        )
        return () => clearTimeout(timer)
    }, [
        search,
        q,
    ])

    const rows = list.data?.pages.flatMap(page => page.items) ?? []
    const active = activeCount(filters)
    const panel = (className?: string) => (
        <VacancyFiltersPanel
            // A new panel when the address is reset elsewhere: its text field starts from the address.
            key={filters.location ?? ''}
            filters={filters}
            facets={facets.data}
            onChange={next => apply(next)}
            onReset={() => {
                setSearch('')
                apply({})
            }}
            className={className}
        />
    )
    return (
        <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <aside
                aria-label={t('filters.label')}
                className="hidden lg:side-panel lg:sticky lg:top-24 lg:block lg:self-start"
            >
                {panel()}
            </aside>
            <div className="grid min-w-0 content-start gap-4">
                <div className="grid gap-2">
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
                        value={search}
                        maxLength={200}
                        placeholder={t('filters.searchPlaceholder')}
                        autoComplete="off"
                        onChange={event => setSearch(event.target.value)}
                    />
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
                <p
                    role="status"
                    className="label text-muted-foreground"
                >
                    {list.isSuccess
                        ? t('list.shown', {
                              shown: rows.length,
                              total: list.data.pages[0]?.total ?? rows.length,
                          })
                        : t('list.loading')}
                </p>
                {list.isPending ? (
                    <div className="grid gap-px">
                        {[
                            0,
                            1,
                            2,
                            3,
                        ].map(key => (
                            <Skeleton
                                key={key}
                                className="h-24"
                            />
                        ))}
                    </div>
                ) : list.isError ? (
                    <div
                        role="alert"
                        className="grid justify-items-start gap-3 border border-destructive p-4"
                    >
                        <p>{t('list.failed')}</p>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => list.refetch()}
                        >
                            {t('list.retry')}
                        </Button>
                    </div>
                ) : rows.length === 0 ? (
                    <div className="grid justify-items-start gap-3 border border-dashed border-line p-5">
                        <p className="text-sm">{active > 0 ? t('list.nothingFound') : t('list.empty')}</p>
                        {active > 0 ? (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setSearch('')
                                    apply({})
                                }}
                            >
                                {t('filters.reset')}
                            </Button>
                        ) : (
                            <Button
                                asChild
                                size="sm"
                            >
                                <Link href="/vacancies/add">{t('list.addFirst')}</Link>
                            </Button>
                        )}
                    </div>
                ) : (
                    <ul className="border border-foreground">
                        {rows.map(vacancy => (
                            <VacancyRow
                                key={vacancy.id}
                                vacancy={vacancy}
                            />
                        ))}
                    </ul>
                )}
                {list.hasNextPage && (
                    <Button
                        type="button"
                        variant="outline"
                        disabled={list.isFetchingNextPage}
                        aria-busy={list.isFetchingNextPage || undefined}
                        onClick={() => list.fetchNextPage()}
                        className="justify-self-center"
                    >
                        {list.isFetchingNextPage && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('list.more')}
                    </Button>
                )}
            </div>
        </div>
    )
}

function VacancyRow({ vacancy }: { vacancy: VacancySummary }) {
    const t = useTranslations('vacancies')
    const format = useFormatter()
    const place = usePlace()(vacancy)
    const title = vacancy.title ?? t('list.untitled')
    return (
        <li className="grid gap-x-6 gap-y-2 border-t border-line px-4 py-4 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="grid min-w-0 gap-1.5">
                <Link
                    href={`/vacancies/${vacancy.id}`}
                    className="text-[0.9375rem] font-bold underline-offset-4 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                    {title}
                </Link>
                <p className="text-xs text-muted-foreground">
                    {[
                        vacancy.company,
                        place,
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                    <VacancyBadges vacancy={vacancy} />
                    {vacancy.duplicateOf && (
                        <Badge
                            asChild
                            variant="warn"
                        >
                            <Link href={`/vacancies/${vacancy.duplicateOf}`}>{t('badges.duplicate')}</Link>
                        </Badge>
                    )}
                </div>
                {vacancy.tags.length > 0 && (
                    <p
                        translate="no"
                        className="text-xs text-muted-foreground"
                    >
                        {vacancy.tags.slice(0, 6).join(' · ')}
                    </p>
                )}
            </div>
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1 sm:grid sm:justify-items-end">
                <p className="label text-muted-foreground">
                    {format.dateTime(new Date(vacancy.createdAt), {
                        dateStyle: 'medium',
                    })}
                </p>
                <AddToPool
                    vacancyId={vacancy.id}
                    name={title}
                    className="-mr-2"
                />
            </div>
        </li>
    )
}
