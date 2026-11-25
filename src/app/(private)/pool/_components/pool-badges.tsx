'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { useFormatter, useTranslations } from 'next-intl'
import { type ApplicationGroup, type ApplicationStatus, type MatchFit } from '@/lib/api/types'

const STATUS_VARIANT = {
    new: 'outline',
    to_apply: 'info',
    applied: 'default',
    hr: 'ok',
    tech: 'ok',
    final: 'ok',
    offer: 'ok',
    rejected: 'danger',
    ghosted: 'secondary',
    skipped: 'secondary',
} as const satisfies Record<ApplicationStatus, string>

const FIT_VARIANT = {
    strong: 'ok',
    partial: 'warn',
    weak: 'danger',
} as const satisfies Record<MatchFit, string>

/** Where an application stands, as a word. */
export function StatusBadge({ status }: { status: ApplicationStatus }) {
    const t = useTranslations('pool.statuses')
    return <Badge variant={STATUS_VARIANT[status]}>{t(status)}</Badge>
}

/** The triage group A–D; A is the strongest, so it is the one that stands out. */
export function GroupBadge({ group }: { group: ApplicationGroup | null }) {
    const t = useTranslations('pool')
    if (!group) return <Badge variant="outline">{t('groups.none')}</Badge>
    return (
        <Badge
            variant={group === 'A' ? 'default' : group === 'D' ? 'secondary' : 'outline'}
            aria-label={t('groupNamed', {
                group,
            })}
        >
            {group}
        </Badge>
    )
}

/** How well the profile covers the vacancy, with the share of must requirements closed. */
export function FitBadge({ fit, score }: { fit: MatchFit | null; score?: number | null }) {
    const t = useTranslations('pool.fits')
    const format = useFormatter()
    if (!fit) return null
    return (
        <Badge variant={FIT_VARIANT[fit]}>
            {t(fit)}
            {score !== null && score !== undefined
                ? ` · ${format.number(score, {
                      style: 'percent',
                  })}`
                : ''}
        </Badge>
    )
}
