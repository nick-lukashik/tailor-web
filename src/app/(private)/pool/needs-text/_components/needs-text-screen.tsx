'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRightIcon, ClipboardPasteIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { toast } from 'sonner'
import { agendaQueries } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { poolKeys } from '@/lib/api/pool'
import { type NeedsTextItem } from '@/lib/api/types'
import { vacanciesApi, vacancyKeys } from '@/lib/api/vacancies'
import { shortLink } from '@/lib/vacancies/intake'
import { AttachTextDialog } from '../../../vacancies/add/_components/attach-text-dialog'
import { ApplicationLink, useDay } from '../../_components/agenda-bits'

/**
 * Links that could not be read and wait for the person's text, what the sheet «Скинуть описание»
 * did: each with the application waiting on it (those first, in triage order), why it could not be
 * read, and the text pasted in place.
 */
export function NeedsTextScreen() {
    const t = useTranslations('agenda.needsText')
    const queryClient = useQueryClient()
    const links = useQuery(agendaQueries.needsText(browserApi))
    const [pasting, setPasting] = useState<NeedsTextItem | null>(null)
    const [problem, setProblem] = useState<string | null>(null)
    const attach = useMutation({
        mutationFn: ({ rawId, text }: { rawId: string; text: string }) =>
            vacanciesApi.attachText(browserApi, rawId, text),
        onSuccess: () => {
            toast.success(t('attached'))
            setPasting(null)
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
            void queryClient.invalidateQueries({
                queryKey: vacancyKeys.all,
            })
        },
        onError: () => setProblem(t('failed')),
    })
    if (links.isPending)
        return (
            <div className="grid gap-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
            </div>
        )
    if (links.isError)
        return (
            <div
                role="alert"
                className="grid justify-items-start gap-3 border border-destructive px-4 py-3 text-sm text-destructive"
            >
                {t('error')}
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void links.refetch()}
                    className="h-11"
                >
                    {t('retry')}
                </Button>
            </div>
        )
    const items = links.data.items
    return (
        <div className="grid gap-4">
            <p
                role="status"
                className="label text-muted-foreground"
            >
                {t('count', {
                    count: items.length,
                })}
            </p>
            {items.length === 0 ? (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">{t('none')}</p>
            ) : (
                <ul
                    aria-label={t('listLabel')}
                    className="grid border border-foreground"
                >
                    {items.map(item => (
                        <Row
                            key={item.raw.id}
                            item={item}
                            onPaste={() => {
                                setProblem(null)
                                setPasting(item)
                            }}
                        />
                    ))}
                </ul>
            )}
            <AttachTextDialog
                key={pasting?.raw.id ?? 'none'}
                item={pasting ? pasting.raw : null}
                pending={attach.isPending}
                problem={problem}
                onClose={() => setPasting(null)}
                onAttach={text => {
                    if (pasting)
                        attach.mutate({
                            rawId: pasting.raw.id,
                            text,
                        })
                }}
            />
        </div>
    )
}

function Row({ item, onPaste }: { item: NeedsTextItem; onPaste: () => void }) {
    const t = useTranslations('agenda.needsText')
    const reasons = useTranslations('vacancies.reasons')
    const format = useDay()
    const { raw, application } = item
    const link = raw.url ? shortLink(raw.url) : raw.id
    const group = application?.group ?? application?.match?.group ?? null
    return (
        <li className="grid gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
            <div className="grid min-w-0 gap-1.5">
                {raw.url ? (
                    <a
                        href={raw.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        translate="no"
                        className="inline-flex items-center gap-1 text-sm break-all underline underline-offset-4 hover:text-muted-foreground"
                    >
                        {link}
                        <ArrowUpRightIcon
                            aria-hidden="true"
                            className="size-3.5 shrink-0"
                        />
                    </a>
                ) : (
                    <span className="text-sm">{link}</span>
                )}
                <span className="flex flex-wrap gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                    {raw.reason && (
                        <span>
                            {t('why', {
                                reason: reasons.has(raw.reason as never) ? reasons(raw.reason as never) : raw.reason,
                            })}
                        </span>
                    )}
                    <span>
                        {raw.reason ? '· ' : ''}
                        {t('added', {
                            date: format(raw.createdAt.slice(0, 10)),
                        })}
                    </span>
                </span>
                {application ? (
                    <div className="grid gap-1 border-l-2 border-foreground pl-3">
                        <span className="label text-[0.625rem] text-muted-foreground">{t('waitingFor')}</span>
                        <div className="flex flex-wrap items-start gap-2">
                            <ApplicationLink application={application} />
                            {group && <Badge variant={group === 'A' ? 'default' : 'outline'}>{group}</Badge>}
                            {application.priority !== null && <Badge variant="outline">P{application.priority}</Badge>}
                        </div>
                    </div>
                ) : (
                    <span className="text-xs text-muted-foreground">{t('noApplication')}</span>
                )}
            </div>
            <Button
                type="button"
                size="sm"
                onClick={onPaste}
                aria-label={t('pasteFor', {
                    link,
                })}
                className="h-11"
            >
                <ClipboardPasteIcon aria-hidden="true" />
                {t('paste')}
            </Button>
        </li>
    )
}
