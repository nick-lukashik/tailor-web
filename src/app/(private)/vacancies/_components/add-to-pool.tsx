'use client'

import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, Loader2Icon, PlusIcon } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolApi, poolKeys, poolQueries } from '@/lib/api/pool'
import { cn } from '@/lib/utils'

/**
 * «В отклики»: takes a vacancy of the base into the person's pool, or, when it is there, links
 * to its application. The pool is read once for the whole page (one query for every row).
 */
export function AddToPool({ vacancyId, name, className }: { vacancyId: string; name: string; className?: string }) {
    const t = useTranslations('vacancies.pool')
    const router = useRouter()
    const queryClient = useQueryClient()
    const pool = useQuery(poolQueries.entire(browserApi))
    const existing = pool.data?.items.find(row => row.vacancyId === vacancyId)

    const add = useMutation({
        mutationKey: [
            ...poolKeys.all,
            'add',
            vacancyId,
        ],
        mutationFn: () =>
            poolApi.create(browserApi, {
                vacancyId,
                status: 'new',
                group: null,
                priority: null,
                notes: '',
                countInFunnel: true,
            }),
        onSuccess: application => {
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
            toast.success(
                t('added', {
                    name,
                }),
                {
                    action: {
                        label: t('open'),
                        onClick: () => router.push(`/pool/${application.id}`),
                    },
                },
            )
        },
        onError: error => {
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
            if (isApiError(error) && error.status === 409) toast.info(t('already'))
            else toast.error(t('failed'))
        },
    })

    if (existing)
        return (
            <Button
                asChild
                variant="ghost"
                size="sm"
                className={cn('h-11', className)}
            >
                <Link
                    href={`/pool/${existing.id}`}
                    aria-label={t('inPoolFor', {
                        name,
                    })}
                >
                    <CheckIcon aria-hidden="true" />
                    {t('inPool')}
                </Link>
            </Button>
        )
    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={add.isPending || pool.isPending}
            aria-busy={add.isPending || undefined}
            onClick={() => add.mutate()}
            aria-label={t('addFor', {
                name,
            })}
            className={cn('h-11', className)}
        >
            {add.isPending ? (
                <Loader2Icon
                    aria-hidden="true"
                    className="animate-spin motion-reduce:animate-none"
                />
            ) : (
                <PlusIcon aria-hidden="true" />
            )}
            {t('add')}
        </Button>
    )
}
