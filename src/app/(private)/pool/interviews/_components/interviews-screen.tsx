'use client'

import { Button } from '@nick-lukashik/ui/button'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useQuery } from '@tanstack/react-query'
import { PencilIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { agendaQueries } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { type InterviewItem } from '@/lib/api/types'
import {
    ApplicationLink,
    nameOf,
    ResultBadge,
    StageBadge,
    useDay,
    useInterviewTime,
    zoneName,
} from '../../_components/agenda-bits'
import { InterviewDialog } from '../../_components/interview-dialog'
import { usePersonDay } from '../../_components/use-person-day'

/** Every interview with its application, what the sheet «Собеседования» held: upcoming first, then the past. */
export function InterviewsScreen() {
    const t = useTranslations('agenda.interviews')
    const interviews = useQuery(agendaQueries.interviews(browserApi))
    const { timeZone, today } = usePersonDay()
    const [editing, setEditing] = useState<InterviewItem | null>(null)
    if (interviews.isPending)
        return (
            <div className="grid gap-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
            </div>
        )
    if (interviews.isError)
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
                    onClick={() => void interviews.refetch()}
                    className="h-11"
                >
                    {t('retry')}
                </Button>
            </div>
        )
    const items = interviews.data.items
    const upcoming = items.filter(item => item.day >= today)
    const past = items.filter(item => item.day < today).reverse()
    return (
        <div className="grid gap-10">
            <p className="text-xs text-muted-foreground">
                {t('zone', {
                    zone: zoneName(timeZone),
                })}
            </p>
            <List
                id="upcoming-title"
                title={t('upcoming')}
                empty={t('noneUpcoming')}
                items={upcoming}
                timeZone={timeZone}
                onEdit={setEditing}
            />
            <List
                id="past-title"
                title={t('past')}
                empty={t('nonePast')}
                items={past}
                timeZone={timeZone}
                onEdit={setEditing}
            />
            {editing && (
                <InterviewDialog
                    key={editing.id}
                    open
                    onClose={() => setEditing(null)}
                    applicationId={editing.applicationId}
                    applicationName={nameOf(editing.application).full}
                    status={editing.application.status}
                    interview={editing}
                    timeZone={timeZone}
                    today={today}
                />
            )}
        </div>
    )
}

function List({
    id,
    title,
    empty,
    items,
    timeZone,
    onEdit,
}: {
    id: string
    title: string
    empty: string
    items: InterviewItem[]
    timeZone: string
    onEdit: (item: InterviewItem) => void
}) {
    return (
        <section
            aria-labelledby={id}
            className="grid gap-3"
        >
            <h2
                id={id}
                className="display text-3xl"
            >
                {title}
            </h2>
            {items.length === 0 ? (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">{empty}</p>
            ) : (
                <ol
                    aria-labelledby={id}
                    className="grid border border-foreground"
                >
                    {items.map(item => (
                        <InterviewRow
                            key={item.id}
                            item={item}
                            timeZone={timeZone}
                            onEdit={() => onEdit(item)}
                        />
                    ))}
                </ol>
            )}
        </section>
    )
}

/** One interview: when, the stage and result, the application, and what the sheet's columns said. */
export function InterviewRow({
    item,
    timeZone,
    onEdit,
    showApplication = true,
}: {
    item: Omit<InterviewItem, 'application'> & Partial<Pick<InterviewItem, 'application'>>
    timeZone: string
    onEdit: () => void
    showApplication?: boolean
}) {
    const t = useTranslations('agenda.interviews')
    const day = useDay()
    const time = useInterviewTime()
    const name = item.application ? nameOf(item.application).full : ''
    return (
        <li className="grid gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-start">
            <div className="grid gap-0.5">
                <span className="text-sm font-bold">{day(item.day, 'weekday')}</span>
                <span className="font-mono text-sm text-soft">{time(item, timeZone)}</span>
            </div>
            <div className="grid min-w-0 gap-2">
                <span className="flex flex-wrap items-center gap-1.5">
                    <StageBadge stage={item.stage} />
                    <ResultBadge result={item.result} />
                </span>
                {showApplication && item.application && (
                    <ApplicationLink
                        application={item.application}
                        hash="interviews-title"
                    />
                )}
                <dl className="grid gap-1 text-xs">
                    {(
                        [
                            'issues',
                            'reason',
                            'next',
                        ] as const
                    )
                        .filter(key => item[key])
                        .map(key => (
                            <div
                                key={key}
                                className="grid gap-x-2 sm:grid-cols-[9rem_minmax(0,1fr)]"
                            >
                                <dt className="text-muted-foreground">{t(key)}</dt>
                                <dd className="text-soft">{item[key]}</dd>
                            </div>
                        ))}
                </dl>
            </div>
            <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onEdit}
                aria-label={t('editFor', {
                    name: name || day(item.day),
                })}
                className="h-11 justify-self-start md:h-9"
            >
                <PencilIcon aria-hidden="true" />
                {t('edit')}
            </Button>
        </li>
    )
}
