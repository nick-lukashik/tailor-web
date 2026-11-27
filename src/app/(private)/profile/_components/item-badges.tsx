'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { useTranslations } from 'next-intl'
import { asArray, asRecord, asText } from '@/lib/profile/paths'
import { useDocument, useOptionText } from './form-context'

/** `2021-03 — now`: the months of an employment or a degree. */
export function usePeriod() {
    const t = useTranslations('profile.cases')
    return (item: Record<string, unknown>) => {
        const start = asText(item.start)
        if (start === '') return ''
        return `${start} — ${asText(item.end) || t('present')}`
    }
}

/**
 * A card's name taken from elsewhere in the document, by the list it is in: an employment of the
 * base CV is named by its job. Null: the card's own fields name it.
 */
export function useItemName(list: string) {
    const document = useDocument()
    return (
        item: unknown,
    ): {
        title: string
        note: string
    } | null => {
        if (list !== 'baseCv.employments') return null
        const employment = asRecord(
            asArray(document.employments).find(entry => asRecord(entry).id === asRecord(item).employmentId),
        )
        return {
            title: asText(asRecord(employment.company).name) || asText(asRecord(item).employmentId),
            note: asText(employment.title),
        }
    }
}

/** What a closed card says besides its name, by the list it is in. */
export function ItemBadges({ list, item }: { list: string; item: unknown }) {
    const document = useDocument()
    const t = useTranslations('profile.cases')
    const optionText = useOptionText()
    const period = usePeriod()
    const record = asRecord(item)
    switch (list) {
        case 'employments': {
            const cases = asArray(document.cases).filter(entry => asRecord(entry).employmentId === record.id).length
            return (
                <>
                    {period(record) && <Badge variant="ghost">{period(record)}</Badge>}
                    <Badge variant="outline">
                        {t('bullets', {
                            count: cases,
                        })}
                    </Badge>
                </>
            )
        }
        case 'skills':
            return <Badge variant="outline">{asArray(record.items).length}</Badge>
        case 'baseCv.employments':
            return (
                <Badge variant="outline">
                    {t('bullets', {
                        count: asArray(record.caseIds).length,
                    })}
                </Badge>
            )
        case 'answers':
            return <Badge variant="outline">{optionText('locale', asText(record.locale))}</Badge>
        case 'voice.templates':
            return (
                <>
                    <Badge variant="outline">{optionText('voiceChannel', asText(record.channel))}</Badge>
                    <Badge variant="outline">{optionText('locale', asText(record.locale))}</Badge>
                </>
            )
        case 'voice.samples':
            return <Badge variant="outline">{optionText('locale', asText(record.locale))}</Badge>
        case 'education.degrees':
            return period(record) ? <Badge variant="ghost">{period(record)}</Badge> : null
        default:
            return null
    }
}
