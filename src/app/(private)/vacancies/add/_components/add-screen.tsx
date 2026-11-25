'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import { browserApi } from '@/lib/api/browser'
import { vacancyKeys, vacancyQueries } from '@/lib/api/vacancies'
import { cn } from '@/lib/utils'
import { IntakeForm } from './intake-form'
import { IntakeProgressView } from './intake-progress'

const RUN_PARAM = 'run'

/**
 * Adding vacancies: the form and the person's earlier runs, then the run just started
 * across the page (its id in the address, so a reload and a shared link keep showing it).
 */
export function AddScreen() {
    const t = useTranslations('vacancies.add')
    const format = useFormatter()
    const params = useSearchParams()
    const queryClient = useQueryClient()
    const runId = params.get(RUN_PARAM)
    const runs = useQuery(vacancyQueries.runs(browserApi))
    const [skipped, setSkipped] = useState<{
        run: string
        count: number
    } | null>(null)

    return (
        <div className="grid gap-10">
            <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
                <IntakeForm
                    onStarted={progress => {
                        queryClient.setQueryData(vacancyKeys.run(progress.run.id), progress)
                        setSkipped(
                            progress.skipped
                                ? {
                                      run: progress.run.id,
                                      count: progress.skipped,
                                  }
                                : null,
                        )
                        const url = new URL(window.location.href)
                        url.searchParams.set(RUN_PARAM, progress.run.id)
                        window.history.pushState(null, '', url)
                    }}
                />
                <section
                    aria-labelledby="runs-title"
                    className="grid content-start gap-3"
                >
                    <h2
                        id="runs-title"
                        className="label text-muted-foreground"
                    >
                        {t('runs')}
                    </h2>
                    {runs.isSuccess && runs.data.items.length === 0 && (
                        <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">
                            {t('noRuns')}
                        </p>
                    )}
                    {runs.isSuccess && runs.data.items.length > 0 && (
                        <ul className="border border-line">
                            {runs.data.items.slice(0, 10).map(run => (
                                <li
                                    key={run.id}
                                    className="border-t border-line first:border-t-0"
                                >
                                    <Link
                                        href={`/vacancies/add?${RUN_PARAM}=${run.id}`}
                                        aria-current={run.id === runId ? 'true' : undefined}
                                        className={cn(
                                            'flex min-h-11 items-center justify-between gap-4 px-4 py-2 text-sm outline-none hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                                            'aria-[current]:bg-foreground aria-[current]:text-background',
                                        )}
                                    >
                                        <span>
                                            {format.dateTime(new Date(run.createdAt), {
                                                dateStyle: 'medium',
                                                timeStyle: 'short',
                                            })}
                                        </span>
                                        <span className="label">
                                            {t('runItems', {
                                                count: run.items,
                                            })}
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                    {runs.isError && <p className="text-sm text-muted-foreground">{t('runsFailed')}</p>}
                </section>
            </div>
            {runId && (
                <IntakeProgressView
                    runId={runId}
                    skipped={skipped?.run === runId ? skipped.count : undefined}
                />
            )}
        </div>
    )
}
