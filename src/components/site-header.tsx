'use client'

import { Monogram } from '@nick-lukashik/ui/brand/wordmark'
import { LiveDot } from '@nick-lukashik/ui/section'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { type AppLocale } from '@/i18n/config'
import { type Account } from '@/lib/session/session'
import { cn } from '@/lib/utils'
import { LocaleSwitch } from './locale-switch'

/** The screens of Tailor, in the order of a day: today, the applications, the base, the profile. */
const links = [
    {
        href: '/today',
        label: 'today',
    },
    {
        href: '/pool',
        label: 'pool',
    },
    {
        href: '/vacancies',
        label: 'vacancies',
    },
    {
        href: '/profile',
        label: 'profile',
    },
] as const

const quiet = 'label inline-flex h-11 items-center px-2 text-muted-foreground hover:text-foreground'

/**
 * `account`: the person signed in, null when nobody is, undefined while the site
 * has no accounts. Nobody without access gets this far (src/proxy.ts), so there is no
 * "Sign in"; sign-out is a plain form that reloads the page anyway. (landing-web's header.)
 */
export function SiteHeader({
    languageNames,
    account,
    accountSite,
}: {
    languageNames: Record<AppLocale, string>
    account?: Account | null
    accountSite?: string
}) {
    const t = useTranslations('nav')
    const meta = useTranslations('meta')
    const pathname = usePathname()
    const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

    return (
        <header className="sticky top-0 z-30 border-b border-foreground bg-background">
            <div className="wrap flex min-h-16 flex-wrap items-center gap-x-6 gap-y-1 py-2 sm:gap-x-9">
                <Link
                    href="/today"
                    className="flex items-baseline gap-3"
                >
                    <Monogram className="text-3xl" />
                    <span className="label text-soft">{meta('siteName')}</span>
                </Link>
                <nav
                    aria-label={t('label')}
                    className="flex flex-wrap items-center gap-x-0.5 sm:gap-x-3"
                >
                    {links.map(link => (
                        <Link
                            key={link.href}
                            href={link.href}
                            aria-current={isCurrent(link.href) ? 'page' : undefined}
                            className={cn(
                                quiet,
                                'px-1.5 text-xs sm:px-2 sm:text-[0.8125rem] aria-[current=page]:font-bold aria-[current=page]:text-foreground aria-[current=page]:underline aria-[current=page]:underline-offset-8',
                            )}
                        >
                            {t(link.label)}
                        </Link>
                    ))}
                </nav>
                <div className="ml-auto flex flex-wrap items-center gap-1">
                    {account ? (
                        <>
                            <a
                                href={`${accountSite}/account`}
                                className={cn(quiet, 'gap-2.5')}
                                title={
                                    account.email
                                        ? t('signedInAs', {
                                              name: account.email,
                                          })
                                        : undefined
                                }
                            >
                                <LiveDot />
                                {/* One row on a wide screen: a long address is cut, its full text is the title. */}
                                <span className="max-w-[14rem] truncate">
                                    {account.name ?? account.email ?? t('account')}
                                </span>
                            </a>
                            <form
                                action="/auth/sign-out"
                                method="post"
                            >
                                <button
                                    type="submit"
                                    className={quiet}
                                >
                                    {t('signOut')}
                                </button>
                            </form>
                        </>
                    ) : null}
                    <LocaleSwitch names={languageNames} />
                </div>
            </div>
        </header>
    )
}
