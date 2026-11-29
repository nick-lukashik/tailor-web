import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { agendaQueries } from '@/lib/api/agenda'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { PoolPart } from '../_components/pool-part'
import { FunnelScreen } from './_components/funnel-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('agenda.funnel.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** The weekly funnel: what the sheet «Воронка» did. */
export default async function FunnelPage() {
    if (!mayEnter(await requestAccess())) return null
    const [t, api] = await Promise.all([
        getTranslations('agenda.funnel'),
        serverApi(),
    ])
    const queryClient = getServerQueryClient()
    await queryClient.query(agendaQueries.funnel(api)).catch(() => null)
    return (
        <PoolPart
            heading={t('heading')}
            lead={t('lead', {
                zone: (queryClient.getQueryData(agendaQueries.funnel(api).queryKey)?.timeZone ?? '').replace(/_/g, ' '),
            })}
        >
            <HydrationBoundary state={dehydrate(queryClient)}>
                <FunnelScreen />
            </HydrationBoundary>
        </PoolPart>
    )
}
