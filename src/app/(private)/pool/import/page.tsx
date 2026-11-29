import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { PoolPart } from '../_components/pool-part'
import { QueueImport } from './_components/queue-import'
import { SheetsImport } from './_components/sheets-import'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('pool.import.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** The old spreadsheet's sheets: the queue into the pool (its links into the base), the others into the agenda. */
export default async function QueueImportPage() {
    if (!mayEnter(await requestAccess())) return null
    const t = await getTranslations('pool')
    return (
        <PoolPart
            heading={t('import.heading')}
            lead={t('import.pageLead')}
        >
            <section
                aria-labelledby="queue-title"
                className="grid gap-4"
            >
                <h2
                    id="queue-title"
                    className="display text-3xl"
                >
                    {t('import.sheets.queueTitle')}
                </h2>
                <p className="max-w-3xl text-sm text-muted-foreground">{t('import.lead')}</p>
                <QueueImport />
            </section>
            <section
                id="sheets"
                aria-labelledby="sheets-title"
                className="grid gap-4"
            >
                <h2
                    id="sheets-title"
                    className="display text-3xl"
                >
                    {t('import.sheets.title')}
                </h2>
                <SheetsImport />
            </section>
        </PoolPart>
    )
}
