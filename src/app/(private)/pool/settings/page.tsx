import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { agendaQueries } from '@/lib/api/agenda'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { PoolPart } from '../_components/pool-part'
import { SettingsScreen } from './_components/settings-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('agenda.settings.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** The rules of the day and the goals of the funnel. */
export default async function SettingsPage() {
    if (!mayEnter(await requestAccess())) return null
    const [t, api] = await Promise.all([
        getTranslations('agenda.settings'),
        serverApi(),
    ])
    const queryClient = getServerQueryClient()
    await queryClient.query(agendaQueries.settings(api)).catch(() => null)
    return (
        <PoolPart
            heading={t('heading')}
            lead={t('lead')}
        >
            <HydrationBoundary state={dehydrate(queryClient)}>
                <SettingsScreen />
            </HydrationBoundary>
        </PoolPart>
    )
}
