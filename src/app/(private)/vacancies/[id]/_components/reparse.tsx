'use client'

import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, RotateCwIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { type VacancyParse } from '@/lib/api/types'
import { parseFinished, vacanciesApi, vacancyKeys, vacancyQueries } from '@/lib/api/vacancies'

/**
 * «Разобрать заново»: a new parse of the vacancy's newest text with a new model call. The
 * parse is followed through its raw item until it finishes; then the card is read again (a
 * new version when the result differs).
 */
export function Reparse({ id }: { id: string }) {
    const t = useTranslations('vacancies.card.reparse')
    const queryClient = useQueryClient()
    const [parse, setParse] = useState<VacancyParse | null>(null)
    const start = useMutation({
        mutationKey: [
            ...vacancyKeys.card(id),
            'reparse',
        ],
        mutationFn: () => vacanciesApi.reparse(browserApi, id),
        onSuccess: started => setParse(started),
        onError: error => toast.error(isApiError(error) && error.status === 409 ? t('busy') : t('failed')),
    })
    const item = useQuery({
        ...vacancyQueries.item(browserApi, parse?.rawId ?? '', parse?.id ?? ''),
        enabled: Boolean(parse),
    })
    const done = parse ? parseFinished(item.data, parse.id) : false
    // The item may still show the previous parse for a moment: until it names this one, this one is queued.
    const current = parse && item.data?.parse?.id === parse.id ? item.data.parse.status : parse?.status
    const status = parse ? (current ?? 'queued') : null

    // The parse has finished: read the card again and say how it went, once.
    useEffect(() => {
        if (!parse || !done) return
        void queryClient.invalidateQueries({
            queryKey: vacancyKeys.card(id),
        })
        void queryClient.invalidateQueries({
            queryKey: vacancyKeys.lists(),
        })
        if (status === 'failed') toast.error(t('parseFailed'))
        else toast.success(t('done'))
        setParse(null)
    }, [
        parse,
        done,
        status,
        id,
        queryClient,
        t,
    ])

    const working = start.isPending || Boolean(parse)
    return (
        <>
            <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={working}
                aria-busy={working || undefined}
                onClick={() => start.mutate()}
                className="h-11"
            >
                {working ? (
                    <Loader2Icon
                        aria-hidden="true"
                        className="animate-spin motion-reduce:animate-none"
                    />
                ) : (
                    <RotateCwIcon aria-hidden="true" />
                )}
                {t('button')}
            </Button>
            <span
                role="status"
                className={parse ? 'text-xs text-info' : 'sr-only'}
            >
                {parse && status ? t(`status.${status as 'queued'}`) : ''}
            </span>
        </>
    )
}
