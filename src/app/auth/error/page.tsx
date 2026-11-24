import { Button } from '@nick-lukashik/ui/button'
import { type Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { accounts } from '@/lib/session/session'

export const metadata: Metadata = {
    robots: {
        index: false,
        follow: false,
    },
}

/** A sign-out that id-api could not do: the person is still signed in, and can try again. */
export default async function AuthErrorPage() {
    if (!accounts) notFound()
    const t = await getTranslations('authError')
    return (
        <div className="wrap flex flex-col items-start gap-5 py-16">
            <h1 className="display text-5xl">{t('title')}</h1>
            <p className="max-w-xl text-soft">{t('body')}</p>
            <Button asChild>
                <a href="/">{t('back')}</a>
            </Button>
        </div>
    )
}
