import { type Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { AddScreen } from './_components/add-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('vacancies.add.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** Adding vacancies: links, a text or a file, and how far each one got. */
export default async function AddVacanciesPage() {
    if (!mayEnter(await requestAccess())) return null
    const t = await getTranslations('vacancies')
    return (
        <div className="wrap grid gap-8 py-8">
            <header className="grid gap-2">
                <p className="label text-muted-foreground">
                    <Link
                        href="/vacancies"
                        className="hover:text-foreground"
                    >
                        {t('heading')}
                    </Link>
                    {' / '}
                    {t('add.crumb')}
                </p>
                <h1 className="display text-5xl">{t('add.heading')}</h1>
                <p className="max-w-3xl text-sm text-muted-foreground">{t('add.lead')}</p>
            </header>
            <AddScreen />
        </div>
    )
}
