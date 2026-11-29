'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { useTranslations } from 'next-intl'
import { type VacancySummary } from '@/lib/api/types'

/** The mode's own word at the head of a location ("Remote, EU"): the badge already says it. */
const MODE_PREFIX = /^(remote|hybrid|on-?site|удал[её]нно|гибрид)\b[\s,·:–—-]*/i

/** Where and how: "Remote · EU", "Hybrid · Berlin", the city alone when the mode is not known. */
export function usePlace() {
    const t = useTranslations('vacancies.remote')
    return (vacancy: Pick<VacancySummary, 'remote' | 'location'>) => {
        const location = vacancy.remote === 'unknown' ? vacancy.location : vacancy.location?.replace(MODE_PREFIX, '')
        return [
            vacancy.remote === 'unknown' ? null : t(vacancy.remote),
            location,
        ]
            .filter(Boolean)
            .join(' · ')
    }
}

/** The badges of a vacancy in a row or a card's head: role, main technology, the AI flags, general, closed. */
export function VacancyBadges({
    vacancy,
    inverted,
}: {
    vacancy: Pick<VacancySummary, 'role' | 'primaryTech' | 'aiRole' | 'aiRequirements' | 'kind' | 'state'>
    /** The role in the kit's inverted badge (the card's head). */
    inverted?: boolean
}) {
    const t = useTranslations('vacancies')
    return (
        <>
            <Badge variant={inverted ? 'default' : 'outline'}>{t(`roles.${vacancy.role}`)}</Badge>
            {vacancy.primaryTech && (
                <Badge
                    variant="outline"
                    translate="no"
                >
                    {vacancy.primaryTech}
                </Badge>
            )}
            {(vacancy.aiRole || vacancy.aiRequirements) && (
                <Badge variant="info">{vacancy.aiRole ? t('badges.aiRole') : t('badges.aiRequirements')}</Badge>
            )}
            {vacancy.kind === 'general' && <Badge variant="warn">{t('kinds.general')}</Badge>}
            {vacancy.state === 'closed' && <Badge variant="secondary">{t('badges.closed')}</Badge>}
        </>
    )
}
