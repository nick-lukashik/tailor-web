'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRightIcon, Loader2Icon } from 'lucide-react'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolApi, poolKeys, poolQueries } from '@/lib/api/pool'
import {
    type Application,
    type ApplicationEvent,
    type ApplicationGroup,
    type ApplicationStatus,
    type ApplicationView,
    type UpdateApplicationInput,
} from '@/lib/api/types'
import { STATUSES } from '@/lib/pool/filters'
import { cn } from '@/lib/utils'
import { usePlace } from '../../../vacancies/_components/vacancy-facts'
import { FitBadge, GroupBadge, StatusBadge } from '../../_components/pool-badges'
import { InterviewsBlock, TasksBlock } from './agenda-blocks'
import { CvBlock } from './cv-block'
import { MatchView } from './match-view'
import { PackBlock } from './pack-block'

const GROUPS = [
    'A',
    'B',
    'C',
    'D',
] as const satisfies readonly ApplicationGroup[]
const CV_VARIANTS = [
    'with_ai_only',
    'without_ai_only',
] as const
const selectClass = 'w-full [&_select]:h-11 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm'

/**
 * One application of the pool: the vacancy it is for (a link to its card), where it stands
 * and how it got there, what the person set (group, priority, CV variant, notes), the earlier
 * applications to the company, and the match of the vacancy with the profile.
 */
export function ApplicationScreen({ id }: { id: string }) {
    const t = useTranslations('pool')
    const view = useQuery(poolQueries.application(browserApi, id))

    if (view.isPending)
        return (
            <p
                role="status"
                className="flex items-center gap-2.5 text-muted-foreground"
            >
                <Loader2Icon
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                />
                {t('application.loading')}
            </p>
        )
    if (view.isError)
        return (
            <div
                role="alert"
                className="grid justify-items-start gap-3 border border-destructive p-4"
            >
                <p>{view.error.status === 404 ? t('application.notFound') : t('application.failed')}</p>
                <div className="flex gap-2">
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                    >
                        <Link href="/pool">{t('application.back')}</Link>
                    </Button>
                    {view.error.status !== 404 && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => view.refetch()}
                        >
                            {t('list.retry')}
                        </Button>
                    )}
                </div>
            </div>
        )
    return <ApplicationPage view={view.data} />
}

function ApplicationPage({ view }: { view: ApplicationView }) {
    const t = useTranslations('pool')
    const vacancyT = useTranslations('vacancies')
    const place = usePlace()
    const { application } = view
    const vacancy = application.vacancy
    const title = vacancy?.title ?? application.label ?? t('list.untitled')
    return (
        <article className="grid gap-8">
            <header className="grid gap-4">
                <p className="label text-muted-foreground">
                    <Link
                        href="/pool"
                        className="hover:text-foreground"
                    >
                        {t('heading')}
                    </Link>
                    {' / '}
                    {vacancy?.company ?? t('list.untitled')}
                </p>
                <h1 className="display text-4xl text-balance sm:text-5xl">{title}</h1>
                <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={application.status} />
                    <GroupBadge group={application.group} />
                    <FitBadge
                        fit={application.match?.fit ?? null}
                        score={application.match?.score}
                    />
                    {vacancy && (
                        <>
                            <Badge variant="outline">
                                {vacancyT.has(`roles.${vacancy.role}` as never)
                                    ? vacancyT(`roles.${vacancy.role}` as never)
                                    : vacancy.role}
                            </Badge>
                            {vacancy.primaryTech && (
                                <Badge
                                    variant="outline"
                                    translate="no"
                                >
                                    {vacancy.primaryTech}
                                </Badge>
                            )}
                            {(vacancy.location || vacancy.remote !== 'unknown') && (
                                <Badge
                                    // A long place ("Remote · North America – South America – Europe") wraps on a phone.
                                    variant="outline"
                                    className="h-auto min-h-6 shrink whitespace-normal"
                                >
                                    {place(vacancy as Parameters<typeof place>[0])}
                                </Badge>
                            )}
                            {vacancy.state === 'closed' && (
                                <Badge variant="secondary">{vacancyT('badges.closed')}</Badge>
                            )}
                        </>
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    {vacancy && (
                        <Button
                            asChild
                            size="sm"
                            className="h-11"
                        >
                            <Link href={`/vacancies/${vacancy.id}`}>{t('application.card')}</Link>
                        </Button>
                    )}
                    {vacancy?.url && (
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-11"
                        >
                            <a
                                href={vacancy.url}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {vacancyT('card.original')}
                                <ArrowUpRightIcon aria-hidden="true" />
                                <span className="sr-only">{vacancyT('card.newTab')}</span>
                            </a>
                        </Button>
                    )}
                </div>
            </header>

            {!application.vacancyId && !application.sameAs && (
                <p className="border border-info/40 bg-info-soft px-4 py-3 text-sm text-info">
                    {t('application.waiting')}
                </p>
            )}
            {application.sameAs && (
                <p className="border border-line px-4 py-3 text-sm">
                    {t.rich('application.sameAs', {
                        link: chunks => (
                            <Link
                                href={`/pool/${application.sameAs}`}
                                className="underline underline-offset-4"
                            >
                                {chunks}
                            </Link>
                        ),
                    })}
                </p>
            )}
            {view.unavailable.length > 0 && (
                <p className="border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
                    {t('application.unavailable')}
                </p>
            )}

            <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="grid min-w-0 content-start gap-10">
                    <JumpLinks />
                    <PackBlock view={view} />
                    <CvBlock view={view} />
                    <MatchView view={view} />
                    <InterviewsBlock view={view} />
                    <TasksBlock view={view} />
                </div>
                <aside className="grid content-start gap-8 lg:border-l lg:border-line lg:pl-8">
                    <EditPanel
                        // A fresh form when the application changes elsewhere (a new revision).
                        key={application.revision}
                        application={application}
                    />
                    <AppliedBefore view={view} />
                    <History history={view.history} />
                </aside>
            </div>
        </article>
    )
}

export function Block({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
    return (
        <section
            aria-labelledby={id}
            className="grid content-start gap-3"
        >
            <h2
                id={id}
                className="label text-muted-foreground"
            >
                {title}
            </h2>
            {children}
        </section>
    )
}

/** What the person sets: status, group, priority, the CV variant and the notes; saved together. */
function EditPanel({ application }: { application: Application }) {
    const t = useTranslations('pool')
    const id = useId()
    const queryClient = useQueryClient()
    const [status, setStatus] = useState<ApplicationStatus>(application.status)
    const [group, setGroup] = useState<string>(application.group ?? '')
    const [priority, setPriority] = useState(application.priority === null ? '' : String(application.priority))
    const [cvVariant, setCvVariant] = useState<string>(application.cvVariant ?? '')
    const [notes, setNotes] = useState(application.notes)
    const [problem, setProblem] = useState<string | null>(null)

    const priorityValue = priority.trim() === '' ? null : Number(priority)
    const priorityBad =
        priorityValue !== null && !(Number.isInteger(priorityValue) && priorityValue >= 1 && priorityValue <= 100)
    const input: UpdateApplicationInput = {
        baseRevision: application.revision,
        ...(status !== application.status
            ? {
                  status,
              }
            : {}),
        ...((group || null) !== application.group
            ? {
                  group: (group || null) as ApplicationGroup | null,
              }
            : {}),
        ...(priorityValue !== application.priority && !priorityBad
            ? {
                  priority: priorityValue,
              }
            : {}),
        ...((cvVariant || null) !== application.cvVariant
            ? {
                  cvVariant: (cvVariant || null) as Application['cvVariant'],
              }
            : {}),
        ...(notes !== application.notes
            ? {
                  notes,
              }
            : {}),
    }
    const changed = Object.keys(input).length > 1

    const save = useMutation({
        mutationKey: [
            ...poolKeys.application(application.id),
            'save',
        ],
        mutationFn: () => poolApi.update(browserApi, application.id, input),
        onSuccess: () => {
            setProblem(null)
            toast.success(t('edit.saved'))
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
        },
        onError: error => {
            if (isApiError(error) && error.status === 409) setProblem(t('edit.conflict'))
            else if (isApiError(error) && error.status === 400)
                setProblem(
                    t('edit.refused', {
                        details: error.details.map(issue => `${issue.path}: ${issue.message}`).join('; '),
                    }),
                )
            else setProblem(t('edit.failed'))
        },
    })

    const submit = (event: FormEvent) => {
        event.preventDefault()
        if (priorityBad) return setProblem(t('edit.priorityRange'))
        save.mutate()
    }

    return (
        <Block
            id="edit-title"
            title={t('edit.title')}
        >
            <form
                onSubmit={submit}
                className="grid gap-4"
            >
                <div className="grid gap-2">
                    <label
                        htmlFor={`${id}-status`}
                        className="label text-muted-foreground"
                    >
                        {t('edit.status')}
                    </label>
                    <NativeSelect
                        id={`${id}-status`}
                        name="status"
                        value={status}
                        onChange={event => setStatus(event.target.value as ApplicationStatus)}
                        className={selectClass}
                    >
                        {STATUSES.map(value => (
                            <NativeSelectOption
                                key={value}
                                value={value}
                            >
                                {t(`statuses.${value}`)}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-2">
                        <label
                            htmlFor={`${id}-group`}
                            className="label text-muted-foreground"
                        >
                            {t('edit.group')}
                        </label>
                        <NativeSelect
                            id={`${id}-group`}
                            name="group"
                            value={group}
                            onChange={event => setGroup(event.target.value)}
                            className={selectClass}
                        >
                            <NativeSelectOption value="">{t('groups.none')}</NativeSelectOption>
                            {GROUPS.map(value => (
                                <NativeSelectOption
                                    key={value}
                                    value={value}
                                >
                                    {value}
                                </NativeSelectOption>
                            ))}
                        </NativeSelect>
                    </div>
                    <div className="grid gap-2">
                        <label
                            htmlFor={`${id}-priority`}
                            className="label text-muted-foreground"
                        >
                            {t('edit.priority')}
                        </label>
                        <Input
                            id={`${id}-priority`}
                            name="priority"
                            inputMode="numeric"
                            autoComplete="off"
                            value={priority}
                            placeholder="1…"
                            aria-invalid={priorityBad || undefined}
                            aria-describedby={`${id}-priority-help`}
                            onChange={event => setPriority(event.target.value)}
                            onBlur={() => setPriority(value => value.trim())}
                            className="h-11 text-base md:text-sm"
                        />
                    </div>
                </div>
                <p
                    id={`${id}-priority-help`}
                    className={cn('-mt-2 text-xs', priorityBad ? 'text-destructive' : 'text-muted-foreground')}
                >
                    {t('edit.priorityHelp')}
                </p>
                <div className="grid gap-2">
                    <label
                        htmlFor={`${id}-cv`}
                        className="label text-muted-foreground"
                    >
                        {t('edit.cv')}
                    </label>
                    <NativeSelect
                        id={`${id}-cv`}
                        name="cvVariant"
                        value={cvVariant}
                        onChange={event => setCvVariant(event.target.value)}
                        className={selectClass}
                    >
                        <NativeSelectOption value="">{t('cvVariants.none')}</NativeSelectOption>
                        {CV_VARIANTS.map(value => (
                            <NativeSelectOption
                                key={value}
                                value={value}
                            >
                                {t(`cvVariants.${value}`)}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                </div>
                <div className="grid gap-2">
                    <label
                        htmlFor={`${id}-notes`}
                        className="label text-muted-foreground"
                    >
                        {t('edit.notes')}
                    </label>
                    <Textarea
                        id={`${id}-notes`}
                        name="notes"
                        rows={5}
                        maxLength={20_000}
                        value={notes}
                        placeholder={t('edit.notesPlaceholder')}
                        onChange={event => setNotes(event.target.value)}
                        className="max-h-[50dvh] min-h-28 overflow-y-auto px-3.5 text-base leading-relaxed md:text-sm"
                    />
                </div>
                {problem && (
                    <p
                        role="alert"
                        className="text-sm text-destructive"
                    >
                        {problem}
                    </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="submit"
                        size="sm"
                        disabled={!changed || save.isPending}
                        aria-busy={save.isPending || undefined}
                        className="h-11 min-w-32"
                    >
                        {save.isPending && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('edit.save')}
                    </Button>
                    <p
                        role="status"
                        className="text-xs text-muted-foreground"
                    >
                        {changed ? t('edit.unsaved') : t('edit.clean')}
                    </p>
                </div>
            </form>
        </Block>
    )
}

/** Earlier applications to the same company (at or past "applied") and rows that repeat this one. */
function AppliedBefore({ view }: { view: ApplicationView }) {
    const t = useTranslations('pool')
    const format = useFormatter()
    const items = (rows: Application[]) => (
        <ul className="grid gap-2">
            {rows.map(row => (
                <li key={row.id}>
                    <Link
                        href={`/pool/${row.id}`}
                        className="grid gap-1 border border-line px-3 py-2.5 text-sm hover:border-foreground"
                    >
                        <span className="font-bold">{row.vacancy?.title ?? row.label ?? t('list.untitled')}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <StatusBadge status={row.status} />
                            {format.dateTime(new Date(row.statusChangedAt), {
                                dateStyle: 'medium',
                            })}
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    )
    return (
        <>
            <Block
                id="before-title"
                title={t('application.before')}
            >
                {view.appliedBefore.length > 0 ? (
                    items(view.appliedBefore)
                ) : (
                    <p className="text-sm text-muted-foreground">{t('application.beforeNone')}</p>
                )}
            </Block>
            {view.sameAs.length > 0 && (
                <Block
                    id="same-title"
                    title={t('application.repeats', {
                        count: view.sameAs.length,
                    })}
                >
                    {items(view.sameAs)}
                </Block>
            )}
        </>
    )
}

/** What happened to the application, oldest first, as the tracker wrote it. */
function History({ history }: { history: ApplicationEvent[] }) {
    const t = useTranslations('pool')
    const format = useFormatter()
    const value = (event: ApplicationEvent, raw: string | null) => {
        if (raw === null) return null
        if (event.kind === 'status' || event.kind === 'imported' || event.kind === 'created')
            return t.has(`statuses.${raw}` as never) ? t(`statuses.${raw}` as never) : raw
        if (event.kind === 'cv') return t.has(`cvVariants.${raw}` as never) ? t(`cvVariants.${raw}` as never) : raw
        if (event.kind === 'linked' || event.kind === 'same_as') return null
        if (event.kind === 'match') {
            // "B/partial": the group and the fit of the match.
            const [group, fit] = raw.split('/')
            return [
                group,
                fit && t.has(`fits.${fit}` as never) ? t(`fits.${fit}` as never) : fit,
            ]
                .filter(Boolean)
                .join(' · ')
        }
        return raw
    }
    return (
        <Block
            id="history-title"
            title={t('history.title')}
        >
            <ol className="grid gap-2.5 border-l border-line pl-4">
                {history.map(event => {
                    const from = value(event, event.from)
                    const to = value(event, event.to)
                    return (
                        <li
                            key={event.id}
                            className="grid gap-0.5 text-sm"
                        >
                            <span>
                                <span className="font-bold">
                                    {t.has(`history.kinds.${event.kind}` as never)
                                        ? t(`history.kinds.${event.kind}` as never)
                                        : event.kind}
                                </span>
                                {to !== null && (
                                    <span className="text-soft">
                                        {from !== null ? ` · ${from} → ${to}` : ` · ${to}`}
                                    </span>
                                )}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {format.dateTime(new Date(event.at), {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                })}
                                {event.cause === 'interview'
                                    ? ` · ${t('history.byInterview')}`
                                    : event.by === null
                                      ? ` · ${t('history.bySystem')}`
                                      : ''}
                            </span>
                        </li>
                    )
                })}
            </ol>
        </Block>
    )
}

/** The page is long: the pack, the CV, the match, the interviews and the tasks are one tap away. */
function JumpLinks() {
    const t = useTranslations('pool.pack.jump')
    return (
        <nav
            aria-label={t('label')}
            className="-mb-4"
        >
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {(
                    [
                        [
                            'pack',
                            'pack-title',
                        ],
                        [
                            'cv',
                            'cv-title',
                        ],
                        [
                            'match',
                            'match-title',
                        ],
                        [
                            'interviews',
                            'interviews-title',
                        ],
                        [
                            'tasks',
                            'tasks-title',
                        ],
                    ] as const
                ).map(([key, target]) => (
                    <li key={key}>
                        <a
                            href={`#${target}`}
                            className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-muted-foreground md:min-h-6"
                        >
                            {t(key)}
                        </a>
                    </li>
                ))}
            </ul>
        </nav>
    )
}
