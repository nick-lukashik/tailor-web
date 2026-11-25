import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { cache } from 'react'
import { serverApi } from '@/lib/api/server'
import { vacancyQueries } from '@/lib/api/vacancies'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { VacancyCard } from './_components/vacancy-card'

/** The card, once per request: the metadata and the page share it. */
const loadCard = cache(async (id: string) =>
    getServerQueryClient()
        .query(vacancyQueries.card(await serverApi(), id))
        .catch(() => null),
)

export async function generateMetadata({ params }: PageProps<'/vacancies/[id]'>): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const [{ id }, t] = await Promise.all([
        params,
        getTranslations('vacancies.card.meta'),
    ])
    const view = await loadCard(id)
    return {
        title: view
            ? [
                  view.document.title,
                  view.document.company,
              ]
                  .filter(Boolean)
                  .join(' · ') || t('title')
            : t('title'),
        description: t('description'),
    }
}

/** One vacancy of the base. A missing one is said on the page (the card's own state), not a bare 404. */
export default async function VacancyPage({ params, searchParams }: PageProps<'/vacancies/[id]'>) {
    if (!mayEnter(await requestAccess())) return null
    const [{ id }, query] = await Promise.all([
        params,
        searchParams,
    ])
    const view = await loadCard(id)
    const version = Number(query.version)
    if (view && Number.isInteger(version) && version > 0 && version !== view.vacancy.version)
        await getServerQueryClient()
            .query(vacancyQueries.version(await serverApi(), id, version))
            .catch(() => null)
    return (
        <div className="wrap py-8">
            <HydrationBoundary state={dehydrate(getServerQueryClient())}>
                <VacancyCard id={id} />
            </HydrationBoundary>
        </div>
    )
}
