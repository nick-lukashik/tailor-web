import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { serverApi } from '@/lib/api/server'
import { vacancyQueries } from '@/lib/api/vacancies'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { filtersFrom } from '@/lib/vacancies/filters'
import { QuickAdd } from './_components/quick-add'
import { VacancyBase } from './_components/vacancy-base'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('vacancies.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** The base of vacancies: add one at the top, filter and open the rest below. */
export default async function VacanciesPage({ searchParams }: PageProps<'/vacancies'>) {
    if (!mayEnter(await requestAccess())) return null
    const params = await searchParams
    const filters = filtersFrom({
        get: name => {
            const value = params[name]
            return typeof value === 'string' ? value : null
        },
    })
    const [t, api] = await Promise.all([
        getTranslations('vacancies'),
        serverApi(),
    ])
    const queryClient = getServerQueryClient()
    const [facets] = await Promise.all([
        queryClient.query(vacancyQueries.facets(api)).catch(() => null),
        queryClient.infiniteQuery(vacancyQueries.list(api, filters)).catch(() => null),
    ])
    return (
        <div className="wrap grid gap-7 py-8">
            <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                <div className="grid gap-2">
                    <h1 className="display text-5xl">{t('heading')}</h1>
                    <p className="text-sm text-muted-foreground">{t('lead')}</p>
                </div>
                {facets && (
                    <p className="label text-muted-foreground">
                        {t('total', {
                            count: facets.total,
                        })}
                    </p>
                )}
            </header>
            <QuickAdd />
            <HydrationBoundary state={dehydrate(queryClient)}>
                <VacancyBase />
            </HydrationBoundary>
        </div>
    )
}
