import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { poolQueries } from '@/lib/api/pool'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { PoolPart } from './_components/pool-part'
import { PoolScreen } from './_components/pool-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('pool.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** The person's applications: what they took from the base, where each stands, how well it fits. */
export default async function PoolPage() {
    if (!mayEnter(await requestAccess())) return null
    const [t, api] = await Promise.all([
        getTranslations('pool'),
        serverApi(),
    ])
    const queryClient = getServerQueryClient()
    await queryClient.query(poolQueries.entire(api)).catch(() => null)
    return (
        <PoolPart
            heading={t('heading')}
            lead={t('lead')}
        >
            <HydrationBoundary state={dehydrate(queryClient)}>
                <PoolScreen />
            </HydrationBoundary>
        </PoolPart>
    )
}
