'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { HistoryIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { type RebuildPart, type Stale } from '@/lib/api/types'
import { type RebuildSummary, staleParts } from '@/lib/pool/rebuild'

/** "Old rules" on a part built by older rules than today's (D-175): a word, never colour alone. */
export function StaleMark() {
    const t = useTranslations('pool.stale')
    return (
        <Badge variant="warn">
            <HistoryIcon aria-hidden="true" />
            {t('mark')}
        </Badge>
    )
}

/** The parts of a row built by older rules, in one badge ("Old rules: match, CV"); nothing when none. */
export function StaleBadge({ stale }: { stale: Stale | null | undefined }) {
    const t = useTranslations('pool.stale')
    const format = useFormatter()
    const parts = staleParts(stale)
    if (parts.length === 0) return null
    return (
        <Badge
            variant="warn"
            className="h-auto min-h-6 shrink whitespace-normal"
        >
            <HistoryIcon aria-hidden="true" />
            {t('parts', {
                list: format.list(
                    parts.map(part => t(`part.${part}`)),
                    {
                        type: 'conjunction',
                    },
                ),
            })}
        </Badge>
    )
}

/** A part's name in the copy, for lists made elsewhere. */
export function usePartName() {
    const t = useTranslations('pool.stale')
    return (part: RebuildPart) => t(`part.${part}`)
}

/** What a rebuild did, in sentences: started, waiting, skipped by reason, failed. */
export function useRebuildLines() {
    const t = useTranslations('pool.rebuild')
    return (summary: RebuildSummary) =>
        [
            t('started', {
                count: summary.started,
            }),
            summary.later > 0
                && t('later', {
                    count: summary.later,
                }),
            summary.skipped.sent > 0
                && t('skipped.sent', {
                    count: summary.skipped.sent,
                }),
            summary.skipped.not_stale > 0
                && t('skipped.not_stale', {
                    count: summary.skipped.not_stale,
                }),
            summary.skipped.no_vacancy > 0
                && t('skipped.no_vacancy', {
                    count: summary.skipped.no_vacancy,
                }),
            summary.failed > 0
                && t('failed', {
                    count: summary.failed,
                }),
        ].filter((line): line is string => Boolean(line))
}
