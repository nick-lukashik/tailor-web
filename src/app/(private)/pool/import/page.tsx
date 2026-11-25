import { type Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { QueueImport } from './_components/queue-import'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('pool.import.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** The owner's old queue sheet into the pool, its links into the base. */
export default async function QueueImportPage() {
    if (!mayEnter(await requestAccess())) return null
    const t = await getTranslations('pool')
    return (
        <div className="wrap grid gap-7 py-8">
            <header className="grid gap-2">
                <p className="label text-muted-foreground">
                    <Link
                        href="/pool"
                        className="hover:text-foreground"
                    >
                        {t('heading')}
                    </Link>
                    {' / '}
                    {t('import.crumb')}
                </p>
                <h1 className="display text-5xl">{t('import.heading')}</h1>
                <p className="max-w-3xl text-sm text-muted-foreground">{t('import.lead')}</p>
            </header>
            <QueueImport />
        </div>
    )
}
