'use client'

import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { useTranslations } from 'next-intl'
import { type ProfileDocument } from '@/lib/api/types'
import { SECTIONS, type Section, sectionCount } from '@/lib/profile/document'
import { cn } from '@/lib/utils'

/**
 * The sections of the document: how much each holds, whether the backend found
 * problems in it and whether it has unsaved changes. A list on a wide screen, a
 * select on a narrow one (the same choice, so only one of them is shown). The
 * sections are links (`?section=cases`): they open in a new tab, and Back returns.
 */
export function SectionNav({
    document,
    current,
    problems,
    changed,
    onChoose,
}: {
    document: ProfileDocument
    current: Section
    problems: Partial<Record<Section, number>>
    changed: Section[]
    onChoose: (section: Section) => void
}) {
    const t = useTranslations('profile')
    return (
        <nav
            aria-label={t('nav.label')}
            className="lg:sticky lg:top-24 lg:self-start"
        >
            <div className="grid gap-2 lg:hidden">
                <label
                    htmlFor="section-select"
                    className="label text-muted-foreground"
                >
                    {t('nav.choose')}
                </label>
                <NativeSelect
                    id="section-select"
                    value={current}
                    onChange={event => onChoose(event.target.value as Section)}
                    className="w-full [&_select]:h-11 [&_select]:px-3.5 [&_select]:text-base"
                >
                    {SECTIONS.map(section => {
                        const count = sectionCount(document, section)
                        const failed = problems[section] ?? 0
                        return (
                            <NativeSelectOption
                                key={section}
                                value={section}
                            >
                                {[
                                    t(`sections.${section}.title`),
                                    count === null ? null : `(${count})`,
                                    failed > 0
                                        ? `· ${t('nav.problems', {
                                              count: failed,
                                          })}`
                                        : null,
                                    changed.includes(section) ? '•' : null,
                                ]
                                    .filter(Boolean)
                                    .join(' ')}
                            </NativeSelectOption>
                        )
                    })}
                </NativeSelect>
            </div>
            <ul className="hidden border border-foreground lg:block">
                {SECTIONS.map(section => {
                    const count = sectionCount(document, section)
                    const failed = problems[section] ?? 0
                    const dirty = changed.includes(section)
                    const active = section === current
                    return (
                        <li
                            key={section}
                            className="border-t border-line first:border-t-0"
                        >
                            <a
                                href={`?section=${section}`}
                                aria-current={active ? 'true' : undefined}
                                onClick={event => {
                                    // New tab, new window and the like keep the plain link.
                                    if (
                                        event.button !== 0
                                        || event.metaKey
                                        || event.ctrlKey
                                        || event.shiftKey
                                        || event.altKey
                                    )
                                        return
                                    event.preventDefault()
                                    onChoose(section)
                                }}
                                className={cn(
                                    'flex h-11 w-full items-center gap-2.5 px-4 text-left text-[0.8125rem] outline-none hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                                    active && 'bg-foreground font-bold text-background hover:bg-foreground',
                                )}
                            >
                                <span className="min-w-0 flex-1 truncate">{t(`sections.${section}.title`)}</span>
                                {dirty && (
                                    <span
                                        role="img"
                                        aria-label={t('nav.changed')}
                                        title={t('nav.changed')}
                                        className={cn(
                                            'size-2 shrink-0 rounded-full bg-signal',
                                            active && 'bg-background',
                                        )}
                                    />
                                )}
                                {failed > 0 && (
                                    <span
                                        className={cn(
                                            'label shrink-0 border border-destructive px-1.5 py-0.5 text-[0.6875rem] text-destructive',
                                            active && 'border-background bg-destructive text-background',
                                        )}
                                    >
                                        <span aria-hidden="true">{failed}</span>
                                        <span className="sr-only">
                                            {t('nav.problems', {
                                                count: failed,
                                            })}
                                        </span>
                                    </span>
                                )}
                                {count !== null && (
                                    <span
                                        className={cn(
                                            'label w-7 shrink-0 text-right text-muted-foreground',
                                            active && 'text-background',
                                        )}
                                    >
                                        <span aria-hidden="true">{count}</span>
                                        <span className="sr-only">
                                            {t('nav.count', {
                                                count,
                                            })}
                                        </span>
                                    </span>
                                )}
                            </a>
                        </li>
                    )
                })}
            </ul>
        </nav>
    )
}
