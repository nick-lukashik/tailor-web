'use client'

import { TriangleAlertIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type Section } from '@/lib/profile/document'
import { countBySection, type Issue, sectionOf } from '@/lib/profile/issues'

/**
 * What the backend refused, said once in full above the form: every issue of this
 * section as a button that leads to its field, those of the document itself, and
 * where else there are some. A field shows its own message too; this list is what
 * guarantees none is missed.
 */
export function Problems({
    issues,
    section,
    onShow,
    onSection,
}: {
    issues: Issue[]
    section: Section
    onShow: (path: string) => void
    onSection: (section: Section) => void
}) {
    const t = useTranslations('profile')
    if (issues.length === 0) return null
    const here = issues.filter(issue => sectionOf(issue.path) === section)
    const general = issues.filter(issue => sectionOf(issue.path) === null)
    const elsewhere = Object.entries(countBySection(issues)).filter(([key]) => key !== section) as [
        Section,
        number,
    ][]
    return (
        <section
            aria-label={t('problems.title')}
            className="grid gap-3 border border-destructive bg-danger-soft p-4"
        >
            <h3 className="flex items-center gap-2.5 text-sm font-bold text-destructive">
                <TriangleAlertIcon
                    aria-hidden="true"
                    className="size-4"
                />
                {t('problems.title')}
            </h3>
            <p className="text-xs text-soft">{t('problems.lead')}</p>
            {general.length > 0 && (
                <ul className="grid gap-1 text-sm">
                    {general.map((issue, index) => (
                        <li
                            // biome-ignore lint/suspicious/noArrayIndexKey: a static list per answer
                            key={index}
                        >
                            <span className="label text-muted-foreground">{issue.path || t('problems.document')}</span>{' '}
                            {issue.message}
                        </li>
                    ))}
                </ul>
            )}
            {here.length > 0 && (
                <ul
                    aria-label={t('problems.inSection')}
                    className="grid gap-1"
                >
                    {here.map((issue, index) => (
                        <li
                            // biome-ignore lint/suspicious/noArrayIndexKey: paths may repeat with different messages
                            key={index}
                        >
                            <button
                                type="button"
                                onClick={() => onShow(issue.path)}
                                className="group/issue flex w-full flex-wrap items-baseline gap-x-3 py-1 text-left text-sm outline-none focus-visible:outline-2 focus-visible:outline-ring"
                            >
                                <code className="text-xs text-destructive group-hover/issue:underline">
                                    {issue.path}
                                </code>
                                <span className="text-soft">{issue.message}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {elsewhere.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft">
                    {elsewhere.map(([key, count]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onSection(key)}
                            className="underline underline-offset-4 outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                            {t(`sections.${key}.title`)} ({count})
                        </button>
                    ))}
                </p>
            )}
        </section>
    )
}
