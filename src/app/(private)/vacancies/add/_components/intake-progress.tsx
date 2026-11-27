'use client'

import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, FileTextIcon, Loader2Icon, RotateCwIcon } from 'lucide-react'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { type IntakeItem } from '@/lib/api/types'
import { vacanciesApi, vacancyKeys, vacancyQueries } from '@/lib/api/vacancies'
import { cn } from '@/lib/utils'
import { shortLink, stageGroup, steps } from '@/lib/vacancies/intake'
import { StageBadge } from '../../_components/stage-badge'
import { AttachTextDialog } from './attach-text-dialog'

/** One step of the way (the mock's step cards): how many items got through it. */
function Step({ name, note, done, total }: { name: string; note: string; done: number; total: number }) {
    const t = useTranslations('vacancies.progress')
    const state = done === total ? 'done' : done > 0 ? 'run' : 'wait'
    return (
        <li
            className={cn(
                'grid gap-1 border p-4',
                state === 'run' ? 'border-foreground' : 'border-line',
                state === 'wait' && 'text-muted-foreground',
            )}
        >
            <div className="flex items-center justify-between gap-3">
                <span className="display text-2xl">{name}</span>
                {state === 'done' ? (
                    <CheckIcon
                        aria-hidden="true"
                        className="size-5 text-ok"
                    />
                ) : null}
            </div>
            <span className="label text-muted-foreground">
                {t('stepCount', {
                    done,
                    total,
                })}
            </span>
            <span className="text-xs text-muted-foreground">{note}</span>
        </li>
    )
}

/**
 * How far each item of a run got, live: the page asks again every 1.5 s while one is
 * on its way. An item that waits for the person says what to do: attach the text,
 * read the link again, parse again.
 */
export function IntakeProgressView({
    runId,
    skipped: skippedAtStart,
}: {
    runId: string
    /** Entries of an imported file left out: only the import's answer names them, not a later read of the run. */
    skipped?: number
}) {
    const t = useTranslations('vacancies.progress')
    const reasons = useTranslations('vacancies.reasons')
    const format = useFormatter()
    const queryClient = useQueryClient()
    const run = useQuery(vacancyQueries.run(browserApi, runId))
    const [attachFor, setAttachFor] = useState<IntakeItem | null>(null)
    const [attachProblem, setAttachProblem] = useState<string | null>(null)

    const refresh = () =>
        queryClient.invalidateQueries({
            queryKey: vacancyKeys.run(runId),
        })
    const attach = useMutation({
        mutationKey: [
            ...vacancyKeys.run(runId),
            'text',
        ],
        mutationFn: ({ item, text }: { item: IntakeItem; text: string }) =>
            vacanciesApi.attachText(browserApi, item.rawId, text),
        onSuccess: () => {
            setAttachFor(null)
            setAttachProblem(null)
            toast.success(t('attached'))
            void refresh()
        },
        onError: error => setAttachProblem(isApiError(error) && error.status === 409 ? t('busy') : t('attachFailed')),
    })
    const retry = useMutation({
        mutationKey: [
            ...vacancyKeys.run(runId),
            'retry',
        ],
        mutationFn: (item: IntakeItem) => vacanciesApi.retry(browserApi, item.rawId),
        onSuccess: () => {
            toast.success(t('retried'))
            void refresh()
        },
        onError: () => toast.error(t('retryFailed')),
    })

    if (run.isPending)
        return (
            <p
                role="status"
                className="flex items-center gap-2.5 text-muted-foreground"
            >
                <Loader2Icon
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                />
                {t('loading')}
            </p>
        )
    if (run.isError)
        return (
            <div
                role="alert"
                className="grid justify-items-start gap-3 border border-destructive p-4"
            >
                <p>{run.error.status === 404 ? t('notFound') : t('failed')}</p>
                {run.error.status !== 404 && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => run.refetch()}
                    >
                        {t('retry')}
                    </Button>
                )}
            </div>
        )

    const { items } = run.data
    const count = steps(items)
    const moving = items.some(item => stageGroup(item.stage) === 'moving')
    return (
        <section
            aria-labelledby="run-title"
            className="grid gap-5"
        >
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2
                    id="run-title"
                    className="display text-3xl"
                >
                    {t('title', {
                        count: items.length,
                    })}
                </h2>
                <p
                    role="status"
                    className="label text-muted-foreground"
                >
                    {moving
                        ? t('working')
                        : count.waiting > 0
                          ? t('waiting', {
                                count: count.waiting,
                            })
                          : t('finished')}
                    {' · '}
                    {format.dateTime(new Date(run.data.run.createdAt), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                    })}
                </p>
            </div>
            {run.data.unavailable.length > 0 && (
                <p className="border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
                    {t('unavailable', {
                        services: run.data.unavailable.join(', '),
                    })}
                </p>
            )}
            <ol className="grid gap-3 sm:grid-cols-3">
                <Step
                    name={t('steps.read')}
                    note={t('steps.readNote')}
                    done={count.read}
                    total={count.total}
                />
                <Step
                    name={t('steps.parse')}
                    note={t('steps.parseNote')}
                    done={count.parsed}
                    total={count.total}
                />
                <Step
                    name={t('steps.base')}
                    note={t('steps.baseNote')}
                    done={count.based}
                    total={count.total}
                />
            </ol>
            <ul
                aria-label={t('items')}
                className="border border-foreground"
            >
                {items.map(item => {
                    const reason = item.reason
                    const reasonText = reason
                        ? reasons.has(reason as never)
                            ? reasons(reason as never)
                            : reason
                        : null
                    const source =
                        item.url !== null
                            ? shortLink(item.url)
                            : t('textSource', {
                                  length: item.textLength,
                              })
                    return (
                        <li
                            key={item.rawId}
                            data-stage={item.stage}
                            className={cn(
                                'grid gap-x-5 gap-y-2 border-t border-line px-4 py-3.5 first:border-t-0 md:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-center',
                                item.stage === 'needs_text' && 'bg-warn-soft',
                                item.stage === 'failed' && 'bg-danger-soft',
                            )}
                        >
                            <span
                                aria-hidden="true"
                                className="label hidden text-muted-foreground md:block"
                            >
                                {item.position + 1}
                            </span>
                            <div className="grid min-w-0 gap-1.5">
                                {item.url ? (
                                    <a
                                        href={item.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        translate="no"
                                        className="truncate text-sm font-bold underline-offset-4 hover:underline"
                                    >
                                        {source}
                                    </a>
                                ) : (
                                    <span className="flex items-center gap-2 text-sm font-bold">
                                        <FileTextIcon
                                            aria-hidden="true"
                                            className="size-4 text-muted-foreground"
                                        />
                                        {source}
                                    </span>
                                )}
                                <ItemResult item={item} />
                            </div>
                            <div className="grid justify-items-start gap-1">
                                <StageBadge stage={item.stage} />
                                {reasonText && <span className="text-xs text-muted-foreground">{reasonText}</span>}
                                {item.parse && item.parse.attempt > 1 && (
                                    <span className="text-xs text-muted-foreground">
                                        {t('attempt', {
                                            attempt: item.parse.attempt,
                                        })}
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2 md:justify-end">
                                {item.stage === 'needs_text' && (
                                    <>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => {
                                                setAttachProblem(null)
                                                setAttachFor(item)
                                            }}
                                            aria-label={t('attachFor', {
                                                source,
                                            })}
                                            className="h-11"
                                        >
                                            {t('attach')}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={retry.isPending}
                                            onClick={() => retry.mutate(item)}
                                            aria-label={t('rereadFor', {
                                                source,
                                            })}
                                            className="h-11"
                                        >
                                            <RotateCwIcon aria-hidden="true" />
                                            {t('reread')}
                                        </Button>
                                    </>
                                )}
                                {item.stage === 'failed' && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={retry.isPending}
                                        onClick={() => retry.mutate(item)}
                                        aria-label={t('reparseFor', {
                                            source,
                                        })}
                                        className="h-11"
                                    >
                                        <RotateCwIcon aria-hidden="true" />
                                        {t('reparse')}
                                    </Button>
                                )}
                            </div>
                        </li>
                    )
                })}
            </ul>
            {(run.data.skipped ?? skippedAtStart) ? (
                <p className="text-sm text-warn">
                    {t('skipped', {
                        count: run.data.skipped ?? skippedAtStart ?? 0,
                    })}
                </p>
            ) : null}
            <AttachTextDialog
                // A fresh dialog per item: the text typed for one never shows for another.
                key={attachFor?.rawId ?? 'none'}
                item={attachFor}
                pending={attach.isPending}
                problem={attachProblem}
                onClose={() => setAttachFor(null)}
                onAttach={text => {
                    if (attachFor)
                        attach.mutate({
                            item: attachFor,
                            text,
                        })
                }}
            />
        </section>
    )
}

/** What came out of an item: the vacancy in the base, the one it repeats, or nothing yet. */
function ItemResult({ item }: { item: IntakeItem }) {
    const t = useTranslations('vacancies.progress')
    const vacancy = item.vacancy
    if (!vacancy)
        return item.parse?.requirements != null ? (
            <span className="text-xs text-muted-foreground">
                {t('requirements', {
                    count: item.parse.requirements,
                })}
            </span>
        ) : null
    const name = [
        vacancy.title,
        vacancy.company,
    ]
        .filter(Boolean)
        .join(' · ')
    if (item.stage === 'duplicate' && vacancy.similarTo)
        return (
            <span className="text-xs text-soft">
                {t.rich('duplicateOf', {
                    link: chunks => (
                        <Link
                            href={`/vacancies/${vacancy.similarTo}`}
                            className="underline underline-offset-4 hover:text-foreground"
                        >
                            {chunks}
                        </Link>
                    ),
                    name: name || t('untitled'),
                })}
            </span>
        )
    return (
        <Link
            href={`/vacancies/${vacancy.id}`}
            className="truncate pb-0.5 text-xs text-soft underline underline-offset-2 hover:text-foreground"
        >
            {name || t('untitled')}
        </Link>
    )
}
