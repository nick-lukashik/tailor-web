'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@nick-lukashik/ui/sheet'
import { useQuery } from '@tanstack/react-query'
import { Loader2Icon, XIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { browserApi } from '@/lib/api/browser'
import { profileQueries } from '@/lib/api/profile'

/**
 * The saved versions, newest first. Choosing one shows it in the form, read only
 * (the screen does that); from there it can be restored.
 */
export function VersionsSheet({
    open,
    onOpenChange,
    currentVersion,
    opening,
    onChoose,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    currentVersion: number | null
    /** The version being loaded. */
    opening: number | null
    onChoose: (version: number) => void
}) {
    const t = useTranslations('profile.versions')
    const format = useFormatter()
    const versions = useQuery({
        ...profileQueries.versions(browserApi),
        enabled: open,
    })
    return (
        <Sheet
            open={open}
            onOpenChange={onOpenChange}
        >
            <SheetContent
                showCloseButton={false}
                className="gap-0 border-foreground"
            >
                <SheetHeader className="gap-2 border-b border-line p-5 pr-14">
                    <SheetTitle>{t('title')}</SheetTitle>
                    <SheetDescription>{t('lead')}</SheetDescription>
                </SheetHeader>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onOpenChange(false)}
                    aria-label={t('close')}
                    className="absolute top-4 right-3"
                >
                    <XIcon aria-hidden="true" />
                </Button>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {versions.isPending ? (
                        <p
                            role="status"
                            className="flex items-center gap-2.5 p-5 text-muted-foreground"
                        >
                            <Loader2Icon
                                aria-hidden="true"
                                className="size-4 animate-spin"
                            />
                            {t('loading')}
                        </p>
                    ) : versions.isError ? (
                        <div
                            role="alert"
                            className="grid justify-items-start gap-3 p-5"
                        >
                            <p>{t('failed')}</p>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => versions.refetch()}
                            >
                                {t('retry')}
                            </Button>
                        </div>
                    ) : versions.data.length === 0 ? (
                        <p className="p-5 text-muted-foreground">{t('empty')}</p>
                    ) : (
                        <ul>
                            {versions.data.map(item => (
                                <li
                                    key={item.version}
                                    className="border-b border-line"
                                >
                                    <button
                                        type="button"
                                        disabled={opening !== null}
                                        onClick={() => onChoose(item.version)}
                                        className="flex w-full items-center gap-3 px-5 py-3.5 text-left outline-none hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                                    >
                                        <span className="grid min-w-0 flex-1 gap-1">
                                            <span className="flex items-center gap-2.5 text-sm font-bold">
                                                {t('item', {
                                                    version: item.version,
                                                })}
                                                {item.version === currentVersion && (
                                                    <Badge variant="ok">{t('current')}</Badge>
                                                )}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {format.dateTime(new Date(item.createdAt), {
                                                    dateStyle: 'medium',
                                                    timeStyle: 'short',
                                                })}
                                                {' · '}
                                                <code>{item.sha256.slice(0, 8)}</code>
                                            </span>
                                        </span>
                                        {opening === item.version && (
                                            <Loader2Icon
                                                aria-hidden="true"
                                                className="size-4 animate-spin"
                                            />
                                        )}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    )
}
