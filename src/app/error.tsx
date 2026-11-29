'use client'

import { Button } from '@nick-lukashik/ui/button'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

type ErrorProps = {
    error: unknown
    retry: () => void
}

/** Errors below the root layout: the header and language stay in place. */
export default function ErrorPage({ error, retry }: ErrorProps) {
    const t = useTranslations('error')
    const digest = typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : undefined

    return (
        <section
            role="alert"
            className="wrap grid justify-items-start gap-5 py-16"
        >
            <title>{t('title')}</title>
            <h1 className="display text-5xl">{t('title')}</h1>
            <p className="max-w-xl text-soft">{t('body')}</p>
            {digest && (
                <p className="label text-muted-foreground">
                    {t('digest', {
                        digest,
                    })}
                </p>
            )}
            <div className="flex flex-wrap gap-3">
                <Button onClick={() => retry()}>{t('retry')}</Button>
                <Button
                    asChild
                    variant="outline"
                >
                    <Link href="/">{t('home')}</Link>
                </Button>
            </div>
        </section>
    )
}
