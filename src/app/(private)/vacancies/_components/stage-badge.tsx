'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type IntakeStage } from '@/lib/api/types'
import { stageGroup } from '@/lib/vacancies/intake'

const VARIANT = {
    queued: 'info',
    fetched: 'info',
    parsed: 'info',
    needs_text: 'warn',
    failed: 'danger',
    in_catalog: 'ok',
    duplicate: 'outline',
} as const satisfies Record<IntakeStage, string>

/** Where an intake item is: a word, a tone and, while the system works on it, a spinner. */
export function StageBadge({ stage }: { stage: IntakeStage }) {
    const t = useTranslations('vacancies.stages')
    return (
        <Badge variant={VARIANT[stage]}>
            {stageGroup(stage) === 'moving' && (
                <Loader2Icon
                    aria-hidden="true"
                    className="animate-spin motion-reduce:animate-none"
                />
            )}
            {t(stage)}
        </Badge>
    )
}
