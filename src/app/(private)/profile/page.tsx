import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { type Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { profileQueries } from '@/lib/api/profile'
import { serverApi } from '@/lib/api/server'
import { getServerQueryClient } from '@/lib/query/server'
import { mayEnter, requestAccess } from '@/lib/session/access'
import { ProfileScreen } from './_components/profile-screen'

export async function generateMetadata(): Promise<Metadata> {
    if (!mayEnter(await requestAccess())) return {}
    const t = await getTranslations('profile.meta')
    return {
        title: t('title'),
        description: t('description'),
    }
}

/**
 * The profile: every section of the document as a form (src/lib/profile/form-spec.ts).
 * The server reads the saved profile once; the editor in the browser owns it from
 * there. A profile that could not be read is asked for again by the browser, which
 * shows the error and a retry.
 */
export default async function ProfilePage() {
    if (!mayEnter(await requestAccess())) return null
    const queryClient = getServerQueryClient()
    await queryClient.query(profileQueries.current(await serverApi())).catch(() => {})
    return (
        <HydrationBoundary state={dehydrate(queryClient)}>
            <ProfileScreen />
        </HydrationBoundary>
    )
}
