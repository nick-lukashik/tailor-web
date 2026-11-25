'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { type Application, type InterviewResult, type InterviewStage } from '@/lib/api/types'

/** The title and company of an application, as the pool shows them. */
export function nameOf(application: Pick<Application, 'label' | 'vacancy'> | null | undefined) {
    const title = application?.vacancy?.title ?? application?.label ?? ''
    const company = application?.vacancy?.company ?? null
    return {
        title,
        company,
        full: company && !title.includes(company) ? `${title}, ${company}` : title,
    }
}

/** An application as a link to its page: the title, the company quieter. */
export function ApplicationLink({
    application,
    hash,
}: {
    application: Pick<Application, 'id' | 'label' | 'vacancy'>
    hash?: string
}) {
    const t = useTranslations('pool')
    const { title, company } = nameOf(application)
    return (
        <Link
            href={`/pool/${application.id}${hash ? `#${hash}` : ''}` as '/pool'}
            className="group grid gap-0.5 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
            <span className="text-sm font-bold underline-offset-4 group-hover:underline">
                {title || t('list.untitled')}
            </span>
            {company && <span className="text-xs text-muted-foreground">{company}</span>}
        </Link>
    )
}

/** A day of the API (`YYYY-MM-DD`, a calendar day): formatted as it is, never shifted by a zone. */
export function useDay() {
    const format = useFormatter()
    return (day: string, style: 'medium' | 'long' | 'weekday' = 'medium') =>
        format.dateTime(
            new Date(`${day}T12:00:00Z`),
            style === 'weekday'
                ? {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      timeZone: 'UTC',
                  }
                : {
                      dateStyle: style,
                      timeZone: 'UTC',
                  },
        )
}

/** The time of an interview in the zone given (the person's), or "time not set". */
export function useInterviewTime() {
    const t = useTranslations('agenda')
    const format = useFormatter()
    return (
        interview: {
            startsAt: string | null
            endsAt: string | null
        },
        timeZone: string,
    ) => {
        if (!interview.startsAt) return t('noTime')
        const time = (at: string) =>
            format.dateTime(new Date(at), {
                hour: '2-digit',
                minute: '2-digit',
                timeZone,
            })
        return interview.endsAt
            ? t('timeRange', {
                  start: time(interview.startsAt),
                  end: time(interview.endsAt),
              })
            : time(interview.startsAt)
    }
}

export function StageBadge({ stage }: { stage: InterviewStage }) {
    const t = useTranslations('agenda.stages')
    return <Badge variant="outline">{t(stage)}</Badge>
}

export function ResultBadge({ result }: { result: InterviewResult | null }) {
    const t = useTranslations('agenda.results')
    if (!result) return <Badge variant="secondary">{t('none')}</Badge>
    return (
        <Badge
            variant={
                result === 'passed'
                    ? 'ok'
                    : result === 'rejected' || result === 'ghosted'
                      ? 'danger'
                      : result === 'waiting'
                        ? 'info'
                        : 'secondary'
            }
        >
            {t(result)}
        </Badge>
    )
}

/** A zone's name for people: `Europe/Lisbon` → `Europe/Lisbon`, `America/New_York` → `America/New York`. */
export const zoneName = (timeZone: string) => timeZone.replace(/_/g, ' ')
