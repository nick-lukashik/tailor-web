import { Button } from '@nick-lukashik/ui/button'
import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { poolQueries } from '@/lib/api/pool'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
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
        <div className="wrap grid gap-7 py-8">
            <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                <div className="grid gap-2">
                    <h1 className="display text-5xl">{t('heading')}</h1>
                    <p className="text-sm text-muted-foreground">{t('lead')}</p>
                </div>
                <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-11"
                >
                    <Link href="/pool/import">{t('importLink')}</Link>
                </Button>
            </header>
            <HydrationBoundary state={dehydrate(queryClient)}>
                <PoolScreen />
            </HydrationBoundary>
        </div>
    )
}
