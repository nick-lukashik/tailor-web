'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { TriangleAlertIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type VacancyRequirement, type VacancyView } from '@/lib/api/types'
import { cn } from '@/lib/utils'

const IMPORTANCE = {
    must: 'default',
    responsibility: 'outline',
    preferred: 'secondary',
} as const

type Dropped = VacancyView['quoteCheck']['dropped'][number]

/** A requirement's categories: the code, its name for screen readers and as a tooltip. */
function Categories({ categories }: { categories: string[] }) {
    const t = useTranslations('profile.categories')
    return (
        <span className="flex flex-wrap gap-1">
            {categories.map(category => {
                const name = t.has(category as never) ? t(category as never) : category
                return (
                    <Badge
                        key={category}
                        variant="outline"
                        title={name}
                        translate="no"
                    >
                        <span aria-hidden="true">{category}</span>
                        <span className="sr-only">{name}</span>
                    </Badge>
                )
            })}
        </span>
    )
}

/**
 * The requirement table of the mock's card: what the vacancy asks, how much it matters,
 * the categories it rates on, the technologies it names, the words of the posting it
 * stands on. Requirements whose quote the parser could not find in the text are left
 * out of the vacancy; they are listed after the others, marked.
 */
export function RequirementsTable({ items, dropped }: { items: VacancyRequirement[]; dropped: Dropped[] }) {
    const t = useTranslations('vacancies.card.requirements')
    const importance = useTranslations('vacancies.importance')
    const rows = [
        ...items.map(item => ({
            ...item,
            unverified: false,
        })),
        ...dropped.map(item => ({
            id: item.id,
            text: item.text,
            quote: item.quote,
            importance: null,
            categories: [] as string[],
            technologies: [] as string[],
            unverified: true,
        })),
    ]
    const quote = (text: string) => (text ? `«${text}»` : '')
    return (
        <>
            <table className="hidden w-full border border-foreground text-sm md:table">
                <caption className="sr-only">{t('caption')}</caption>
                <thead>
                    <tr className="bg-foreground text-left text-background">
                        <th
                            scope="col"
                            className="label w-12 px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('id')}
                        </th>
                        <th
                            scope="col"
                            className="label px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('text')}
                        </th>
                        <th
                            scope="col"
                            className="label w-40 px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('importance')}
                        </th>
                        <th
                            scope="col"
                            className="label w-32 px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('categories')}
                        </th>
                        <th
                            scope="col"
                            className="label w-44 px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('technologies')}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr
                            key={row.id}
                            className={cn('border-t border-line align-top', row.unverified && 'bg-warn-soft')}
                        >
                            <td
                                translate="no"
                                className="px-3 py-3 text-xs text-muted-foreground"
                            >
                                {row.id}
                            </td>
                            <td className="px-3 py-3">
                                <p className="font-medium">{row.text}</p>
                                {row.quote && (
                                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                        {quote(row.quote)}
                                    </p>
                                )}
                            </td>
                            <td className="px-3 py-3">
                                {row.importance ? (
                                    <Badge variant={IMPORTANCE[row.importance]}>{importance(row.importance)}</Badge>
                                ) : (
                                    <Badge variant="warn">
                                        <TriangleAlertIcon aria-hidden="true" />
                                        {t('unverified')}
                                    </Badge>
                                )}
                            </td>
                            <td className="px-3 py-3">
                                <Categories categories={row.categories} />
                            </td>
                            <td
                                translate="no"
                                className="px-3 py-3 text-xs text-soft"
                            >
                                {row.technologies.join(', ')}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <ol
                aria-label={t('caption')}
                className="border border-foreground md:hidden"
            >
                {rows.map(row => (
                    <li
                        key={row.id}
                        className={cn(
                            'grid gap-2 border-t border-line p-3.5 first:border-t-0',
                            row.unverified && 'bg-warn-soft',
                        )}
                    >
                        <div className="flex flex-wrap items-center gap-2">
                            <span
                                translate="no"
                                className="label text-muted-foreground"
                            >
                                {row.id}
                            </span>
                            {row.importance ? (
                                <Badge variant={IMPORTANCE[row.importance]}>{importance(row.importance)}</Badge>
                            ) : (
                                <Badge variant="warn">{t('unverified')}</Badge>
                            )}
                            <Categories categories={row.categories} />
                        </div>
                        <p className="text-sm font-medium">{row.text}</p>
                        {row.technologies.length > 0 && (
                            <p
                                translate="no"
                                className="text-xs text-soft"
                            >
                                {row.technologies.join(', ')}
                            </p>
                        )}
                        {row.quote && (
                            <p className="text-xs leading-relaxed text-muted-foreground">{quote(row.quote)}</p>
                        )}
                    </li>
                ))}
            </ol>
            {dropped.length > 0 && (
                <p className="text-xs text-warn">
                    {t('unverifiedNote', {
                        count: dropped.length,
                    })}
                </p>
            )}
        </>
    )
}
