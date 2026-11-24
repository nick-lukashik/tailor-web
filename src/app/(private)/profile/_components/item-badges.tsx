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
                    {record.aiOnly === true && <Badge variant="info">{t('aiOnly')}</Badge>}
                    <Badge variant="outline">
                        {t('bullets', {
                            count: cases,
                        })}
                    </Badge>
                </>
            )
        }
        case 'skills':
            return (
                <>
                    {record.aiOnly === true && <Badge variant="info">{t('aiOnly')}</Badge>}
                    <Badge variant="outline">{asArray(record.items).length}</Badge>
                </>
            )
        case 'summary':
            return record.aiOnly === true ? <Badge variant="info">{t('aiOnly')}</Badge> : null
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
