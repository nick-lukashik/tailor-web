import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { agendaQueries } from '@/lib/api/agenda'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { TodayScreen } from './_components/today-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('today.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** The start of the day: where to apply, who to remind, interviews, mail tasks, links waiting for a text. */
export default async function TodayPage() {
    if (!mayEnter(await requestAccess())) return null
    const api = await serverApi()
    const queryClient = getServerQueryClient()
    await queryClient.query(agendaQueries.today(api)).catch(() => null)
    return (
        <div className="wrap grid gap-7 py-8">
            <HydrationBoundary state={dehydrate(queryClient)}>
                <TodayScreen />
            </HydrationBoundary>
        </div>
    )
}
