'use client'

import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, RotateCwIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { poolApi, poolKeys } from '@/lib/api/pool'
import { type ApplicationView } from '@/lib/api/types'
import { isSent, REBUILD_PARTS, staleParts, summarize } from '@/lib/pool/rebuild'
import { usePartName, useRebuildLines } from '../../_components/stale'

/**
 * What of the application was built by older rules than today's (D-175), and "Rebuild" for its
 * not yet sent parts. Nothing is rebuilt by itself; a sent application is never rebuilt.
 */
export function RebuildPanel({ view }: { view: ApplicationView }) {
    const t = useTranslations('pool.rebuild')
    const format = useFormatter()
    const partName = usePartName()
    const lines = useRebuildLines()
    const queryClient = useQueryClient()
    const [said, setSaid] = useState<string[] | null>(null)
    const { application } = view
    const parts = staleParts(view.stale)
    const rebuild = useMutation({
        mutationKey: [
            ...poolKeys.application(application.id),
            'rebuild',
        ],
        mutationFn: () =>
            poolApi.rebuildOne(browserApi, application.id, {
                parts: [
                    ...REBUILD_PARTS,
                ],
                onlyStale: true,
            }),
        onSuccess: result => {
            const text = lines(
                summarize([
                    result,
                ]),
            )
            setSaid(text)
            if (result.failed.length > 0) toast.error(text.join(' '))
            else toast.success(text.join(' '))
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
        },
        onError: () => toast.error(t('error')),
    })
    if (parts.length === 0 && !said) return null
    const sent = isSent(application.status)
    return (
        <section
            aria-labelledby="rebuild-title"
            className="grid gap-3 border border-warn/40 bg-warn-soft px-4 py-3"
        >
            <h2
                id="rebuild-title"
                className="label text-warn"
            >
                {t('title')}
            </h2>
            {parts.length > 0 && (
                <p className="text-sm">
                    {t('lead', {
                        list: format.list(parts.map(partName), {
                            type: 'conjunction',
                        }),
                    })}
                </p>
            )}
            {sent ? (
                <p className="text-sm text-soft">{t('sentNote')}</p>
            ) : (
                parts.length > 0 && (
                    <Button
                        type="button"
                        size="sm"
                        disabled={rebuild.isPending}
                        aria-busy={rebuild.isPending || undefined}
                        onClick={() => rebuild.mutate()}
                        className="h-11 justify-self-start"
                    >
                        {rebuild.isPending ? (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        ) : (
                            <RotateCwIcon aria-hidden="true" />
                        )}
                        {t('one')}
                    </Button>
                )
            )}
            <div
                role="status"
                className="grid gap-0.5 text-sm text-soft empty:hidden"
            >
                {said?.map(line => (
                    <p key={line}>{line}</p>
                ))}
            </div>
        </section>
    )
}
