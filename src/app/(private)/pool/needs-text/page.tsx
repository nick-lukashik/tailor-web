import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { agendaQueries } from '@/lib/api/agenda'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { PoolPart } from '../_components/pool-part'
import { NeedsTextScreen } from './_components/needs-text-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('agenda.needsText.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** Links that could not be read: what the sheet «Скинуть описание» did. */
export default async function NeedsTextPage() {
    if (!mayEnter(await requestAccess())) return null
    const [t, api] = await Promise.all([
        getTranslations('agenda.needsText'),
        serverApi(),
    ])
    const queryClient = getServerQueryClient()
    await queryClient.query(agendaQueries.needsText(api)).catch(() => null)
    return (
        <PoolPart
            heading={t('heading')}
            lead={t('lead')}
        >
            <HydrationBoundary state={dehydrate(queryClient)}>
                <NeedsTextScreen />
            </HydrationBoundary>
        </PoolPart>
    )
}
