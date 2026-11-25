'use client'

import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { type FormEvent, useId, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { vacanciesApi, vacancyKeys } from '@/lib/api/vacancies'
import { quickEntry } from '@/lib/vacancies/intake'

/**
 * One link or one text, added from the top of the base (the mock's add bar); the run
 * opens on the add page, where its progress is shown. A batch goes through that page.
 */
export function QuickAdd() {
    const t = useTranslations('vacancies.quickAdd')
    const id = useId()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [value, setValue] = useState('')
    const [problem, setProblem] = useState<string | null>(null)
    const add = useMutation({
        mutationKey: [
            ...vacancyKeys.all,
            'quick-add',
        ],
        mutationFn: (input: string) => {
            const entry = quickEntry(input)
            if (!entry) throw new Error('empty')
            return vacanciesApi.intake(browserApi, {
                items: [
                    entry,
                ],
            })
        },
        onSuccess: progress => {
            void queryClient.invalidateQueries({
                queryKey: vacancyKeys.runs(),
            })
            router.push(`/vacancies/add?run=${progress.run.id}`)
        },
        onError: () => toast.error(t('failed')),
    })
    const submit = (event: FormEvent) => {
        event.preventDefault()
        if (!quickEntry(value)) {
            setProblem(t('empty'))
            return
        }
        setProblem(null)
        add.mutate(value)
    }
    return (
        <form
            onSubmit={submit}
            className="grid gap-2"
        >
            <label
                htmlFor={id}
                className="sr-only"
            >
                {t('label')}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                    id={id}
                    name="vacancy"
                    value={value}
                    onChange={event => {
                        setValue(event.target.value)
                        setProblem(null)
                    }}
                    placeholder={t('placeholder')}
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? `${id}-problem` : undefined}
                    className="h-12 flex-1"
                />
                <div className="flex gap-2">
                    <Button
                        type="submit"
                        disabled={add.isPending}
                        aria-busy={add.isPending || undefined}
                        className="h-12 flex-1 sm:flex-none"
                    >
                        {add.isPending && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('submit')}
                    </Button>
                    <Button
                        asChild
                        variant="outline"
                        className="h-12 flex-1 sm:flex-none"
                    >
                        <Link href="/vacancies/add">{t('batch')}</Link>
                    </Button>
                </div>
            </div>
            {problem && (
                <p
                    id={`${id}-problem`}
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {problem}
                </p>
            )}
        </form>
    )
}
