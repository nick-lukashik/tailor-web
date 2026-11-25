import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { agendaQueries } from '@/lib/api/agenda'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { PoolPart } from '../_components/pool-part'
import { InterviewsScreen } from './_components/interviews-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('agenda.interviews.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** Every interview with its application: what the sheet «Собеседования» did. */
export default async function InterviewsPage() {
    if (!mayEnter(await requestAccess())) return null
    const [t, api] = await Promise.all([
        getTranslations('agenda.interviews'),
        serverApi(),
    ])
    const queryClient = getServerQueryClient()
    await queryClient.query(agendaQueries.interviews(api)).catch(() => null)
    return (
        <PoolPart
            heading={t('heading')}
            lead={t('lead')}
        >
            <HydrationBoundary state={dehydrate(queryClient)}>
                <InterviewsScreen />
            </HydrationBoundary>
        </PoolPart>
    )
}
