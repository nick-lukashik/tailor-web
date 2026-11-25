import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { agendaQueries } from '@/lib/api/agenda'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { PoolPart } from '../_components/pool-part'
import { TasksScreen } from './_components/tasks-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('agenda.tasks.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/** Tasks from mail: what the sheet «Почта: тесты и интервью» did. */
export default async function TasksPage() {
    if (!mayEnter(await requestAccess())) return null
    const [t, api] = await Promise.all([
        getTranslations('agenda.tasks'),
        serverApi(),
    ])
    const queryClient = getServerQueryClient()
    await queryClient.query(agendaQueries.tasks(api)).catch(() => null)
    return (
        <PoolPart
            heading={t('heading')}
            lead={t('lead')}
        >
            <HydrationBoundary state={dehydrate(queryClient)}>
                <TasksScreen />
            </HydrationBoundary>
        </PoolPart>
    )
}
