import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { cache } from 'react'
import { poolQueries } from '@/lib/api/pool'
import { profileQueries } from '@/lib/api/profile'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { ApplicationScreen } from './_components/application-screen'

/** The application, once per request: the metadata and the page share it. */
const loadApplication = cache(async (id: string) =>
    getServerQueryClient()
        .query(poolQueries.application(await serverApi(), id))
        .catch(() => null),
)

export async function generateMetadata({ params }: PageProps<'/pool/[id]'>): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const [{ id }, t] = await Promise.all([
        params,
        getTranslations('pool.application.meta'),
    ])
    const view = await loadApplication(id)
    const application = view?.application
    return {
        title:
            (application?.vacancy
                ? [
                      application.vacancy.title,
                      application.vacancy.company,
                  ]
                      .filter(Boolean)
                      .join(' · ')
                : application?.label) || t('title'),
        description: t('description'),
    }
}

/** One application: the vacancy, where it stands, its history and the match with the profile. */
export default async function ApplicationPage({ params }: PageProps<'/pool/[id]'>) {
    if (!mayEnter(await requestAccess())) return null
    const { id } = await params
    await Promise.all([
        loadApplication(id),
        // Case titles for the match: the profile names them.
        getServerQueryClient()
            .query(profileQueries.current(await serverApi()))
            .catch(() => null),
    ])
    return (
        <div className="wrap py-8">
            <HydrationBoundary state={dehydrate(getServerQueryClient())}>
                <ApplicationScreen id={id} />
            </HydrationBoundary>
        </div>
    )
}
