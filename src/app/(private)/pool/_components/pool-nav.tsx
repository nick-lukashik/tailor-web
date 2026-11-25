'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'

/** The parts of the applications, as the owner's sheet had them: one row of links above each part. */
const PARTS = [
    [
        '/pool',
        'list',
    ],
    [
        '/pool/funnel',
        'funnel',
    ],
    [
        '/pool/interviews',
        'interviews',
    ],
    [
        '/pool/tasks',
        'tasks',
    ],
    [
        '/pool/needs-text',
        'needsText',
    ],
    [
        '/pool/settings',
        'settings',
    ],
    [
        '/pool/import',
        'import',
    ],
] as const

export function PoolNav() {
    const t = useTranslations('pool.nav')
    const pathname = usePathname()
    return (
        <nav
            aria-label={t('label')}
            // On a phone the row scrolls sideways rather than wrapping into a block.
            className="-mx-4 overflow-x-auto overscroll-x-contain px-4 sm:mx-0 sm:px-0"
        >
            <ul className="flex w-max gap-x-1 border-b border-line sm:w-auto sm:flex-wrap">
                {PARTS.map(([href, key]) => {
                    const current = pathname === href
                    return (
                        <li key={href}>
                            <Link
                                href={href}
                                aria-current={current ? 'page' : undefined}
                                className={cn(
                                    'label -mb-px inline-flex h-11 items-center border-b-2 px-3 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                                    current ? 'border-foreground text-foreground' : 'border-transparent',
                                )}
                            >
                                {t(key)}
                            </Link>
                        </li>
                    )
                })}
            </ul>
        </nav>
    )
}
