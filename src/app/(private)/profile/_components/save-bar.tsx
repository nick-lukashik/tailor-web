'use client'

import { Button } from '@nick-lukashik/ui/button'
import { LiveDot } from '@nick-lukashik/ui/section'
import { Loader2Icon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { type Profile } from '@/lib/api/types'
import { type Section } from '@/lib/profile/document'
import { cn } from '@/lib/utils'

/**
 * Stays at the bottom of the window: whether there are unsaved changes and where,
 * which version is saved and when, Save and Discard.
 */
export function SaveBar({
    base,
    changed,
    saving,
    problems,
    onSave,
    onDiscard,
}: {
    base: Profile | null
    changed: Section[]
    saving: boolean
    problems: number
    onSave: () => void
    onDiscard: () => void
}) {
    const t = useTranslations('profile')
    const format = useFormatter()
    const dirty = changed.length > 0
    return (
        <section
            aria-label={t('save.region')}
            className="sticky bottom-0 z-20 border-t border-foreground bg-background"
        >
            <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
                <div className="grid min-w-0 gap-1">
                    <p
                        role="status"
                        className={cn(
                            'flex items-center gap-2.5 text-sm font-bold',
                            !dirty && 'font-normal text-muted-foreground',
                        )}
                    >
                        {dirty ? (
                            <LiveDot className="bg-warn" />
                        ) : (
                            <span
                                aria-hidden="true"
                                className="size-2 shrink-0 rounded-full border border-muted-foreground"
                            />
                        )}
                        <span className="min-w-0 truncate">
                            {dirty
                                ? t('save.unsavedIn', {
                                      sections: changed.map(section => t(`sections.${section}.title`)).join(', '),
                                  })
                                : base
                                  ? t('save.clean')
                                  : t('save.notSavedYet')}
                        </span>
                    </p>
                    <p className="label text-muted-foreground">
                        {base ? (
                            <>
                                {t('save.version', {
                                    version: base.version,
                                })}
                                {' · '}
                                {t('save.savedAt', {
                                    date: format.dateTime(new Date(base.updatedAt), {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    }),
                                })}
                            </>
                        ) : (
                            t('save.notSavedYet')
                        )}
                        {problems > 0 && (
                            <span className="text-destructive">
                                {' · '}
                                {t('nav.problems', {
                                    count: problems,
                                })}
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!dirty || saving}
                        onClick={onDiscard}
                        className="h-11"
                    >
                        {t('save.discard')}
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        // Before the first save an empty profile can be saved as it is.
                        disabled={(base !== null && !dirty) || saving}
                        aria-busy={saving || undefined}
                        title={t('save.shortcut')}
                        onClick={onSave}
                        className="h-11 min-w-36"
                    >
                        {saving && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('save.save')}
                    </Button>
                </div>
            </div>
        </section>
    )
}
