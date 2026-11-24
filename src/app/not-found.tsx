import { Button } from '@nick-lukashik/ui/button'
import { type Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('notFound')
    // Next.js marks 404 responses noindex itself.
    return {
        title: t('title'),
        description: t('body'),
    }
}

/** Unknown addresses and every notFound() call, in the reader's language. */
export default async function NotFound() {
    const t = await getTranslations('notFound')
    return (
        <section className="wrap grid justify-items-start gap-5 py-16">
            <p className="label text-muted-foreground">404</p>
            <h1 className="display text-5xl">{t('title')}</h1>
            <p className="max-w-xl text-soft">{t('body')}</p>
            <div className="flex flex-wrap gap-3">
                <Button asChild>
                    <Link href="/">{t('home')}</Link>
                </Button>
            </div>
        </section>
    )
}
