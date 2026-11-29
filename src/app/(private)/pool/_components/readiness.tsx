'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type Readiness, type ReadinessState } from '@/lib/api/types'

/** The parts a person applies with, in the order they are used (D-159). */
export const READINESS_PARTS = [
    'cv',
    'answers',
    'letters',
] as const

const VARIANT: Record<ReadinessState, 'ok' | 'info' | 'outline' | 'danger'> = {
    ready: 'ok',
    running: 'info',
    none: 'outline',
    failed: 'danger',
}

/**
 * What of an application is ready to send: the CV, the form answers and the letters of the
 * materials, each ready, in progress, missing or failed, in words (never colour alone).
 */
export function ReadinessBadges({ readiness, name }: { readiness: Readiness; name: string }) {
    const t = useTranslations('pool.readiness')
    return (
        // A line, not a list: the rows it sits in are list items already. The label says whose it is.
        <p className="flex flex-wrap items-center gap-1.5">
            <span className="sr-only">
                {t('label', {
                    name,
                })}
            </span>
            {READINESS_PARTS.map(part => (
                <Badge
                    key={part}
                    variant={VARIANT[readiness[part]]}
                >
                    {readiness[part] === 'running' && (
                        <Loader2Icon
                            aria-hidden="true"
                            className="animate-spin motion-reduce:animate-none"
                        />
                    )}
                    {t('item', {
                        part: t(`parts.${part}`),
                        state: t(`states.${readiness[part]}`),
                    })}
                </Badge>
            ))}
        </p>
    )
}
