'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightIcon, ArrowUpRightIcon, CheckIcon, Loader2Icon, MessageSquareIcon, PackageIcon } from 'lucide-react'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { useId } from 'react'
import { toast } from 'sonner'
import { agendaApi, agendaQueries } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolApi, poolKeys } from '@/lib/api/pool'
import {
    type ApplicationStatus,
    type FollowUpItem,
    type InterviewItem,
    type TaskItem,
    type TodayItem,
    type TodayView,
} from '@/lib/api/types'
import { cn } from '@/lib/utils'
import {
    ApplicationLink,
    nameOf,
    ResultBadge,
    StageBadge,
    useDay,
    useInterviewTime,
    zoneName,
} from '../../pool/_components/agenda-bits'
import { ReadinessBadges } from '../../pool/_components/readiness'
import { StaleBadge } from '../../pool/_components/stale'

/** Where a "no answer?" application can be set from here. */
const NEXT_STATUSES: ApplicationStatus[] = [
    'applied',
    'hr',
    'tech',
    'final',
    'offer',
    'rejected',
    'ghosted',
]

/**
 * The start of the day, what the sheet's triage did: where to apply today in triage order, each
 * row with what of it is ready (one click marks one applied, with undo), "no answer?",
 * interviews today and tomorrow, open mail tasks, and how many links wait for a text.
 */
export function TodayScreen() {
    const t = useTranslations('today')
    const day = useDay()
    const today = useQuery(agendaQueries.today(browserApi))
    if (today.isPending)
        return (
            <div className="grid gap-4">
                <Skeleton className="h-12 w-64" />
                <Skeleton className="h-40 w-full" />
                <Skeleton className="h-40 w-full" />
            </div>
        )
    if (today.isError)
        return (
            <div
                role="alert"
                className="grid justify-items-start gap-3 border border-destructive px-4 py-3 text-sm text-destructive"
            >
                {t('error')}
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void today.refetch()}
                    className="h-11"
                >
                    {t('retry')}
                </Button>
            </div>
        )
    const view = today.data
    return (
        <div className="grid gap-8">
            <header className="grid gap-1">
                <h1 className="display text-5xl">{t('heading')}</h1>
                <p className="text-sm text-muted-foreground">
                    {t('date', {
                        date: day(view.day, 'long'),
                        zone: zoneName(view.timeZone),
                    })}
                </p>
            </header>
            {view.unavailable.map(service => (
                <p
                    key={service}
                    className="border border-warn px-4 py-3 text-sm text-soft"
                >
                    {t(`unavailable.${service}`)}
                </p>
            ))}
            <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="grid min-w-0 content-start gap-10">
                    <Apply view={view} />
                    <FollowUps view={view} />
                </div>
                <aside className="grid min-w-0 content-start gap-10">
                    <NeedsText count={view.needsText} />
                    <Interviews view={view} />
                    <Tasks view={view} />
                </aside>
            </div>
        </div>
    )
}

function Section({
    id,
    title,
    lead,
    action,
    children,
}: {
    id: string
    title: string
    lead?: string
    action?: React.ReactNode
    children: React.ReactNode
}) {
    return (
        <section
            aria-labelledby={id}
            className="grid content-start gap-4"
        >
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <div className="grid gap-1">
                    <h2
                        id={id}
                        className="display text-3xl"
                    >
                        {title}
                    </h2>
                    {lead && <p className="max-w-2xl text-sm text-muted-foreground">{lead}</p>}
                </div>
                {action}
            </div>
            {children}
        </section>
    )
}

/** How many went out today, with the applications that have no group yet. No limits (D-158). */
function AppliedToday({ view }: { view: TodayView }) {
    const t = useTranslations('today.apply')
    return (
        <p className="label text-muted-foreground">
            {t('appliedToday', {
                count: view.apply.appliedTodayTotal,
            })}
        </p>
    )
}

function Apply({ view }: { view: TodayView }) {
    const t = useTranslations('today.apply')
    const { apply } = view
    return (
        <Section
            id="apply-title"
            title={t('title')}
            lead={t('lead')}
        >
            <AppliedToday view={view} />
            {apply.items.length === 0 ? (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">{t('empty')}</p>
            ) : (
                <ol
                    aria-label={t('listLabel')}
                    className="grid border border-foreground"
                >
                    {apply.items.map((item, index) => (
                        <ApplyRow
                            key={item.id}
                            item={item}
                            position={index + 1}
                            timeZone={view.timeZone}
                        />
                    ))}
                </ol>
            )}
            <div className="grid gap-1 text-sm text-muted-foreground">
                {apply.more > 0 && (
                    <p>
                        {t('more', {
                            count: apply.more,
                        })}{' '}
                        <Link
                            href="/pool?status=new,to_apply"
                            className="underline underline-offset-4 hover:text-foreground"
                        >
                            {t('toPool')}
                        </Link>
                    </p>
                )}
                {apply.untriaged > 0 && (
                    <p>
                        {t('untriaged', {
                            count: apply.untriaged,
                        })}{' '}
                        <Link
                            href="/pool?group=none&status=new,to_apply"
                            className="underline underline-offset-4 hover:text-foreground"
                        >
                            {t('setGroups')}
                        </Link>
                    </p>
                )}
            </div>
        </Section>
    )
}

/** Changes a status and keeps the day, the pool and the application in step. */
function useStatusChange() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: ({ id, status, revision }: { id: string; status: ApplicationStatus; revision: number }) =>
            poolApi.update(browserApi, id, {
                status,
                baseRevision: revision,
            }),
        onSettled: () =>
            queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            }),
    })
}

function ApplyRow({ item, position, timeZone }: { item: TodayItem; position: number; timeZone: string }) {
    const t = useTranslations('today.apply')
    const statuses = useTranslations('pool.statuses')
    const format = useFormatter()
    const change = useStatusChange()
    const queryClient = useQueryClient()
    const { full } = nameOf(item)
    const group = item.group ?? item.match?.group ?? null
    const mark = () =>
        change.mutate(
            {
                id: item.id,
                status: 'applied',
                revision: item.revision,
            },
            {
                onSuccess: updated =>
                    toast.success(
                        t('marked', {
                            name: full,
                            time: format.dateTime(new Date(updated.statusChangedAt), {
                                hour: '2-digit',
                                minute: '2-digit',
                                timeZone,
                            }),
                        }),
                        {
                            duration: 10_000,
                            action: {
                                label: t('undo'),
                                // The row has left the list by now: the undo does not live in it.
                                onClick: async () => {
                                    try {
                                        await poolApi.update(browserApi, item.id, {
                                            status: item.status,
                                            baseRevision: updated.revision,
                                        })
                                        toast(
                                            t('undone', {
                                                name: full,
                                                status: statuses(item.status),
                                            }),
                                        )
                                    } catch (error) {
                                        toast.error(
                                            isApiError(error) && error.status === 409 ? t('conflict') : t('failed'),
                                        )
                                    } finally {
                                        void queryClient.invalidateQueries({
                                            queryKey: poolKeys.all,
                                        })
                                    }
                                },
                            },
                        },
                    ),
                onError: error => toast.error(isApiError(error) && error.status === 409 ? t('conflict') : t('failed')),
            },
        )
    return (
        <li className="grid gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[2rem_minmax(0,1fr)_auto] sm:items-center">
            <span
                aria-hidden="true"
                className="label hidden text-muted-foreground sm:block"
            >
                {String(position).padStart(2, '0')}
            </span>
            <div className="grid min-w-0 gap-1.5">
                <ApplicationLink application={item} />
                <div className="flex flex-wrap gap-1.5">
                    {group && <Badge variant={group === 'A' ? 'default' : 'outline'}>{group}</Badge>}
                    {item.priority !== null && <Badge variant="outline">P{item.priority}</Badge>}
                    <Badge variant="secondary">{statuses(item.status)}</Badge>
                    <StaleBadge stale={item.stale} />
                </div>
                {item.readiness ? (
                    <ReadinessBadges
                        readiness={item.readiness}
                        name={full}
                    />
                ) : (
                    item.cv?.status !== 'ready' && <p className="text-xs text-muted-foreground">{t('noCv')}</p>
                )}
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
                {/* The materials only once the CV is built (D-159): until then the row says what is missing. */}
                {(item.readiness ? item.readiness.cv === 'ready' : item.cv?.status === 'ready') && (
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-11"
                    >
                        <Link
                            href={`/pool/${item.id}#pack-title` as '/pool'}
                            aria-label={t('openPackFor', {
                                name: full,
                            })}
                        >
                            <PackageIcon aria-hidden="true" />
                            {t('openPack')}
                        </Link>
                    </Button>
                )}
                <Button
                    type="button"
                    size="sm"
                    disabled={change.isPending}
                    aria-busy={change.isPending || undefined}
                    onClick={mark}
                    aria-label={t('markAppliedFor', {
                        name: full,
                    })}
                    className="h-11"
                >
                    {change.isPending ? (
                        <Loader2Icon
                            aria-hidden="true"
                            className="animate-spin motion-reduce:animate-none"
                        />
                    ) : (
                        <CheckIcon aria-hidden="true" />
                    )}
                    {t('markApplied')}
                </Button>
            </div>
        </li>
    )
}

function FollowUps({ view }: { view: TodayView }) {
    const t = useTranslations('today.followUps')
    return (
        <Section
            id="follow-ups-title"
            title={t('title')}
            lead={t('lead')}
        >
            {view.followUps.length === 0 ? (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">{t('empty')}</p>
            ) : (
                <ul
                    aria-label={t('listLabel')}
                    className="grid border border-foreground"
                >
                    {view.followUps.map(item => (
                        <FollowUpRow
                            key={item.id}
                            item={item}
                        />
                    ))}
                </ul>
            )}
        </Section>
    )
}

function FollowUpRow({ item }: { item: FollowUpItem }) {
    const t = useTranslations('today.followUps')
    const statuses = useTranslations('pool.statuses')
    const id = useId()
    const queryClient = useQueryClient()
    const change = useStatusChange()
    const { full } = nameOf(item)
    const wrote = useMutation({
        mutationFn: () => agendaApi.followUp(browserApi, item.id),
        onSuccess: () => {
            toast.success(
                t('noted', {
                    name: full,
                }),
            )
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
        },
    })
    return (
        <li className="grid gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="grid min-w-0 gap-1.5">
                <ApplicationLink application={item} />
                <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">{statuses(item.status)}</Badge>
                    <Badge variant="warn">
                        {t('silent', {
                            count: item.silentDays,
                        })}
                    </Badge>
                </div>
            </div>
            <div className="flex flex-wrap items-end gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={wrote.isPending}
                    aria-busy={wrote.isPending || undefined}
                    onClick={() => wrote.mutate()}
                    aria-label={t('wroteFor', {
                        name: full,
                    })}
                    className="h-11"
                >
                    <MessageSquareIcon aria-hidden="true" />
                    {t('wrote')}
                </Button>
                <span className="grid gap-1">
                    <label
                        htmlFor={`${id}-status`}
                        className="label text-[0.625rem] text-muted-foreground"
                    >
                        <span aria-hidden="true">{t('status')}</span>
                        <span className="sr-only">
                            {t('statusFor', {
                                name: full,
                            })}
                        </span>
                    </label>
                    <NativeSelect
                        id={`${id}-status`}
                        value={item.status}
                        disabled={change.isPending}
                        onChange={event => {
                            const status = event.target.value as ApplicationStatus
                            change.mutate(
                                {
                                    id: item.id,
                                    status,
                                    revision: item.revision,
                                },
                                {
                                    onSuccess: () =>
                                        toast.success(
                                            t('statusSaved', {
                                                name: full,
                                                status: statuses(status),
                                            }),
                                        ),
                                },
                            )
                        }}
                        className="w-44 [&_select]:h-11 [&_select]:text-base md:[&_select]:text-sm"
                    >
                        {NEXT_STATUSES.map(status => (
                            <NativeSelectOption
                                key={status}
                                value={status}
                            >
                                {statuses(status)}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                </span>
            </div>
        </li>
    )
}

function Interviews({ view }: { view: TodayView }) {
    const t = useTranslations('today.interviews')
    const time = useInterviewTime()
    const list = (items: InterviewItem[], heading: string, key: string) => (
        <div className="grid gap-2">
            <h3 className="label text-muted-foreground">{heading}</h3>
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('none')}</p>
            ) : (
                <ul
                    aria-label={heading}
                    className="grid border border-foreground"
                >
                    {items.map(item => (
                        <li
                            key={`${key}-${item.id}`}
                            className="grid gap-1.5 border-t border-line px-4 py-3 first:border-t-0"
                        >
                            <span className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-bold">{time(item, view.timeZone)}</span>
                                <StageBadge stage={item.stage} />
                                {item.result && <ResultBadge result={item.result} />}
                            </span>
                            <ApplicationLink
                                application={item.application}
                                hash="interviews-title"
                            />
                            {item.next && <span className="text-xs text-soft">{item.next}</span>}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
    return (
        <Section
            id="interviews-title"
            title={t('title')}
            action={
                <Link
                    href="/pool/interviews"
                    className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                    {t('all')}
                </Link>
            }
        >
            {list(view.interviews.today, t('today'), 'today')}
            {list(view.interviews.tomorrow, t('tomorrow'), 'tomorrow')}
        </Section>
    )
}

function Tasks({ view }: { view: TodayView }) {
    const t = useTranslations('today.tasks')
    return (
        <Section
            id="tasks-title"
            title={t('title')}
            action={
                <Link
                    href="/pool/tasks"
                    className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                    {t('all')}
                </Link>
            }
        >
            {view.tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('none')}</p>
            ) : (
                <ul
                    aria-label={t('title')}
                    className="grid border border-foreground"
                >
                    {view.tasks.map(task => (
                        <TaskRow
                            key={task.id}
                            task={task}
                            today={view.day}
                        />
                    ))}
                </ul>
            )}
        </Section>
    )
}

function TaskRow({ task, today }: { task: TaskItem; today: string }) {
    const t = useTranslations('agenda.tasks')
    const kinds = useTranslations('agenda.kinds')
    const day = useDay()
    const queryClient = useQueryClient()
    const done = useMutation({
        mutationFn: () =>
            agendaApi.updateTask(browserApi, task.id, {
                status: 'done',
                baseRevision: task.revision,
            }),
        onSuccess: () =>
            queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            }),
    })
    const overdue = task.dueOn !== null && task.dueOn < today
    return (
        <li className="grid gap-1.5 border-t border-line px-4 py-3 first:border-t-0">
            <span className="flex flex-wrap items-center gap-2">
                <Badge variant={task.kind === 'caution' ? 'warn' : 'outline'}>{kinds(task.kind)}</Badge>
                {task.dueOn && (
                    <span className={cn('text-xs', overdue ? 'text-destructive' : 'text-muted-foreground')}>
                        {t('due', {
                            date: day(task.dueOn, 'weekday'),
                        })}
                        {overdue ? ` · ${t('overdue')}` : ''}
                    </span>
                )}
            </span>
            <span className="text-sm">{task.ask}</span>
            {task.application ? (
                <ApplicationLink
                    application={task.application}
                    hash="tasks-title"
                />
            ) : (
                task.company && <span className="text-xs text-muted-foreground">{task.company}</span>
            )}
            <span className="flex flex-wrap gap-2 pt-1">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={done.isPending}
                    aria-busy={done.isPending || undefined}
                    onClick={() => done.mutate()}
                    aria-label={t('doneFor', {
                        ask: task.ask,
                    })}
                    className="h-11 md:h-9"
                >
                    <CheckIcon aria-hidden="true" />
                    {t('done')}
                </Button>
                {task.link && (
                    <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-11 md:h-9"
                    >
                        <a
                            href={task.link}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {t('openMail')}
                            <ArrowUpRightIcon aria-hidden="true" />
                        </a>
                    </Button>
                )}
            </span>
        </li>
    )
}

function NeedsText({ count }: { count: number | null }) {
    const t = useTranslations('today.needsText')
    return (
        <Section
            id="needs-text-title"
            title={t('title')}
        >
            <p className="text-sm text-soft">
                {count === null
                    ? '—'
                    : t('count', {
                          count,
                      })}
            </p>
            {count !== null && count > 0 && (
                <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-11 justify-self-start"
                >
                    <Link href="/pool/needs-text">
                        {t('open')}
                        <ArrowRightIcon aria-hidden="true" />
                    </Link>
                </Button>
            )}
        </Section>
    )
}
