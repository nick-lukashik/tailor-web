'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRightIcon, CheckIcon, PencilIcon, PlusIcon, RotateCcwIcon } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { toast } from 'sonner'
import { agendaApi, agendaQueries } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolKeys } from '@/lib/api/pool'
import { type Task, type TaskItem, type TaskStatus } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { ApplicationLink, useDay } from '../../_components/agenda-bits'
import { TaskDialog } from '../../_components/task-dialog'
import { usePersonDay } from '../../_components/use-person-day'

const FILTER_PARAM = 'show'

/** Tasks from mail, what the sheet «Почта: тесты и интервью» held: the open ones, or all; add and edit. */
export function TasksScreen() {
    const t = useTranslations('agenda.tasks')
    const params = useSearchParams()
    const all = params.get(FILTER_PARAM) === 'all'
    const tasks = useQuery(agendaQueries.tasks(browserApi))
    const { today } = usePersonDay()
    const [editing, setEditing] = useState<Task | 'new' | null>(null)
    const choose = (next: 'open' | 'all') => {
        const url = new URL(window.location.href)
        if (next === 'all') url.searchParams.set(FILTER_PARAM, 'all')
        else url.searchParams.delete(FILTER_PARAM)
        window.history.replaceState(null, '', url)
    }
    if (tasks.isPending)
        return (
            <div className="grid gap-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
            </div>
        )
    if (tasks.isError)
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
                    onClick={() => void tasks.refetch()}
                    className="h-11"
                >
                    {t('retry')}
                </Button>
            </div>
        )
    const items = tasks.data.items.filter(task => all || task.status === 'todo')
    const open = tasks.data.items.filter(task => task.status === 'todo').length
    return (
        <div className="grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <nav aria-label={t('filter.label')}>
                    <ul className="flex">
                        {(
                            [
                                [
                                    'open',
                                    open,
                                ],
                                [
                                    'all',
                                    tasks.data.items.length,
                                ],
                            ] as const
                        ).map(([value, count]) => {
                            const current = (value === 'all') === all
                            return (
                                <li
                                    key={value}
                                    className="not-first:-ml-px"
                                >
                                    <a
                                        href={value === 'all' ? `?${FILTER_PARAM}=all` : '?'}
                                        aria-current={current ? 'true' : undefined}
                                        onClick={event => {
                                            if (
                                                event.button !== 0
                                                || event.metaKey
                                                || event.ctrlKey
                                                || event.shiftKey
                                                || event.altKey
                                            )
                                                return
                                            event.preventDefault()
                                            choose(value)
                                        }}
                                        className={cn(
                                            'flex h-11 items-center gap-2 border px-4 text-xs font-bold tracking-[0.1em] uppercase outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                                            current
                                                ? 'border-foreground bg-foreground text-background'
                                                : 'border-line text-muted-foreground hover:border-foreground hover:text-foreground',
                                        )}
                                    >
                                        {t(`filter.${value}`)}
                                        <span className="font-mono font-normal">{count}</span>
                                    </a>
                                </li>
                            )
                        })}
                    </ul>
                </nav>
                <Button
                    type="button"
                    size="sm"
                    onClick={() => setEditing('new')}
                    className="h-11"
                >
                    <PlusIcon aria-hidden="true" />
                    {t('add')}
                </Button>
            </div>
            {items.length === 0 ? (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">{t('none')}</p>
            ) : (
                <ul
                    aria-label={t('listLabel')}
                    className="grid border border-foreground"
                >
                    {items.map(task => (
                        <TaskRow
                            key={task.id}
                            task={task}
                            today={today}
                            onEdit={() => setEditing(task)}
                        />
                    ))}
                </ul>
            )}
            {editing && (
                <TaskDialog
                    key={editing === 'new' ? 'new' : editing.id}
                    open
                    onClose={() => setEditing(null)}
                    task={editing === 'new' ? null : editing}
                    today={today}
                />
            )}
        </div>
    )
}

/** One task: its kind, what they ask and what to do, its application or company, dates, and its actions. */
export function TaskRow({
    task,
    today,
    onEdit,
    showApplication = true,
}: {
    task: Task & Partial<Pick<TaskItem, 'application'>>
    today: string
    onEdit: () => void
    showApplication?: boolean
}) {
    const t = useTranslations('agenda.tasks')
    const kinds = useTranslations('agenda.kinds')
    const statuses = useTranslations('agenda.taskStatuses')
    const day = useDay()
    const queryClient = useQueryClient()
    const change = useMutation({
        mutationFn: (status: TaskStatus) =>
            agendaApi.updateTask(browserApi, task.id, {
                status,
                baseRevision: task.revision,
            }),
        onSuccess: (_, status) =>
            toast.success(
                t('statusSaved', {
                    ask: task.ask,
                    status: statuses(status),
                }),
            ),
        onError: error =>
            toast.error(isApiError(error) && error.status === 409 ? t('form.conflict') : t('form.failed')),
        onSettled: () =>
            queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            }),
    })
    const overdue = task.status === 'todo' && task.dueOn !== null && task.dueOn < today
    return (
        <li
            className={cn(
                'grid gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start',
                task.status !== 'todo' && 'text-muted-foreground',
            )}
        >
            <div className="grid min-w-0 gap-1.5">
                <span className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={task.kind === 'caution' ? 'warn' : 'outline'}>{kinds(task.kind)}</Badge>
                    <Badge variant={task.status === 'todo' ? 'info' : task.status === 'done' ? 'ok' : 'secondary'}>
                        {statuses(task.status)}
                    </Badge>
                    {task.receivedOn && (
                        <span className="text-xs text-muted-foreground">
                            {t('received', {
                                date: day(task.receivedOn, 'weekday'),
                            })}
                        </span>
                    )}
                    {task.dueOn && (
                        <span className={cn('text-xs', overdue ? 'text-destructive' : 'text-muted-foreground')}>
                            {task.receivedOn ? '· ' : ''}
                            {t('due', {
                                date: day(task.dueOn, 'weekday'),
                            })}
                            {overdue ? ` · ${t('overdue')}` : ''}
                        </span>
                    )}
                </span>
                <span className={cn('text-sm', task.status === 'todo' && 'font-bold text-foreground')}>{task.ask}</span>
                {task.todo && <span className="text-xs whitespace-pre-wrap text-soft">{task.todo}</span>}
                {showApplication
                    && (task.application ? (
                        <ApplicationLink
                            application={task.application}
                            hash="tasks-title"
                        />
                    ) : (
                        task.company && <span className="text-xs text-muted-foreground">{task.company}</span>
                    ))}
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
                {task.status === 'todo' ? (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={change.isPending}
                        aria-busy={change.isPending || undefined}
                        onClick={() => change.mutate('done')}
                        aria-label={t('doneFor', {
                            ask: task.ask,
                        })}
                        className="h-11 md:h-9"
                    >
                        <CheckIcon aria-hidden="true" />
                        {t('done')}
                    </Button>
                ) : (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={change.isPending}
                        onClick={() => change.mutate('todo')}
                        aria-label={t('reopenFor', {
                            ask: task.ask,
                        })}
                        className="h-11 md:h-9"
                    >
                        <RotateCcwIcon aria-hidden="true" />
                        {t('reopen')}
                    </Button>
                )}
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onEdit}
                    aria-label={t('editFor', {
                        ask: task.ask,
                    })}
                    className="h-11 md:h-9"
                >
                    <PencilIcon aria-hidden="true" />
                    {t('edit')}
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
            </div>
        </li>
    )
}
