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

/** What a rebuild did, in sentences: started, what starts later and after what, skipped by reason, failed with its code. */
export function useRebuildLines() {
    const t = useTranslations('pool.rebuild')
    const part = usePartName()
    const format = useFormatter()
    const list = (parts: RebuildPart[]) =>
        format.list(parts.map(part), {
            type: 'conjunction',
        })
    return (summary: RebuildSummary): string[] => [
        t('started', {
            count: summary.started,
        }),
        ...summary.later.map(group =>
            t('later', {
                count: group.count,
                parts: list(group.parts),
                after: list(group.after),
            }),
        ),
        ...(
            [
                'sent',
                'not_stale',
                'no_vacancy',
            ] as const
        )
            .filter(reason => summary.skipped[reason] > 0)
            .map(reason =>
                t(`skipped.${reason}`, {
                    count: summary.skipped[reason],
                }),
            ),
        ...summary.failed.map(group =>
            t('failed', {
                count: group.count,
                part: part(group.part),
                code: group.code,
            }),
        ),
    ]
}
