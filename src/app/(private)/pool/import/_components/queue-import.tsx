'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileUpIcon, Loader2Icon } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { type ChangeEvent, useId, useRef, useState } from 'react'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolApi, poolKeys } from '@/lib/api/pool'
import { type QueueFile, type QueueImport as QueueImportResult } from '@/lib/api/types'
import { vacancyKeys } from '@/lib/api/vacancies'

/** The body cap of the /api proxy. */
const MAX_FILE_BYTES = 1024 * 1024
const OUTCOMES = [
    'linked',
    'waiting',
    'same_as',
    'no_vacancy',
] as const

/** A queue file is `{ rows: [{ number, … }] }`: what is not one is said before anything is sent. */
function asQueueFile(json: unknown): QueueFile | null {
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null
    const rows = (
        json as {
            rows?: unknown
        }
    ).rows
    if (!Array.isArray(rows) || rows.length === 0) return null
    if (
        !rows.every(
            row =>
                row
                && typeof row === 'object'
                && Number.isInteger(
                    (
                        row as {
                            number?: unknown
                        }
                    ).number,
                ),
        )
    )
        return null
    return json as QueueFile
}

/**
 * The import of the owner's old queue sheet (a JSON export): its links go to intake (only those
 * the pool has no raw item for, or all of them), every row becomes an application; then what
 * came of it, row by row in counts.
 */
export function QueueImport() {
    const t = useTranslations('pool.import')
    const id = useId()
    const queryClient = useQueryClient()
    const fileInput = useRef<HTMLInputElement>(null)
    const [intake, setIntake] = useState<'new' | 'all'>('new')
    const [fileName, setFileName] = useState<string | null>(null)
    const [problem, setProblem] = useState<string | null>(null)

    const start = useMutation({
        mutationKey: [
            ...poolKeys.all,
            'import',
        ],
        mutationFn: (file: QueueFile) =>
            poolApi.importQueue(browserApi, {
                ...file,
                intake,
            }),
        onSuccess: () => {
            setProblem(null)
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
            void queryClient.invalidateQueries({
                queryKey: vacancyKeys.runs(),
            })
        },
        onError: error => {
            if (isApiError(error) && error.status === 413) setProblem(t('errors.tooLarge'))
            else if (isApiError(error) && error.status === 400)
                setProblem(
                    t('errors.refused', {
                        details:
                            error.details.map(issue => `${issue.path}: ${issue.message}`).join('; ') || error.message,
                    }),
                )
            else if (isApiError(error) && (error.code === 'UNAVAILABLE' || error.code === 'TIMEOUT'))
                setProblem(t('errors.slow'))
            else setProblem(t('errors.failed'))
        },
    })

    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setFileName(file.name)
        start.reset()
        if (file.size > MAX_FILE_BYTES) return setProblem(t('errors.tooLarge'))
        let json: unknown
        try {
            json = JSON.parse(await file.text())
        } catch {
            return setProblem(t('errors.notJson'))
        }
        const queue = asQueueFile(json)
        if (!queue) return setProblem(t('errors.notQueue'))
        setProblem(null)
        start.mutate(queue)
    }

    return (
        <div className="grid gap-8">
            <div className="grid max-w-3xl gap-5 border border-foreground p-5">
                <fieldset className="grid gap-2">
                    <legend className="label mb-2 text-muted-foreground">{t('intake.label')}</legend>
                    {(
                        [
                            'new',
                            'all',
                        ] as const
                    ).map(value => (
                        <label
                            key={value}
                            htmlFor={`${id}-${value}`}
                            className="flex min-h-11 cursor-pointer items-start gap-3 border border-line px-3.5 py-2.5 text-sm has-checked:border-foreground"
                        >
                            <input
                                id={`${id}-${value}`}
                                type="radio"
                                name="intake"
                                value={value}
                                checked={intake === value}
                                onChange={() => setIntake(value)}
                                className="mt-1 size-4 accent-foreground"
                            />
                            <span className="grid gap-0.5">
                                <span className="font-bold">{t(`intake.${value}`)}</span>
                                <span className="text-xs text-muted-foreground">{t(`intake.${value}Help`)}</span>
                            </span>
                        </label>
                    ))}
                </fieldset>
                <p className="text-sm text-soft">{t('help')}</p>
                <input
                    ref={fileInput}
                    type="file"
                    accept="application/json,.json"
                    // Opened by the button below; out of the tab order and the accessibility tree.
                    className="hidden"
                    aria-label={t('fileLabel')}
                    onChange={onFile}
                />
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="button"
                        disabled={start.isPending}
                        aria-busy={start.isPending || undefined}
                        onClick={() => fileInput.current?.click()}
                        className="min-w-44"
                    >
                        {start.isPending ? (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        ) : (
                            <FileUpIcon aria-hidden="true" />
                        )}
                        {t('choose')}
                    </Button>
                    {fileName && (
                        <p className="text-xs text-muted-foreground">
                            {t('chosen', {
                                name: fileName,
                            })}
                        </p>
                    )}
                </div>
                <p
                    role="status"
                    className={start.isPending ? 'text-sm text-info' : 'sr-only'}
                >
                    {start.isPending ? t('working') : ''}
                </p>
                {problem && (
                    <p
                        role="alert"
                        className="text-sm text-destructive"
                    >
                        {problem}
                    </p>
                )}
            </div>
            {start.data && <ImportResult result={start.data} />}
        </div>
    )
}

function ImportResult({ result }: { result: QueueImportResult }) {
    const t = useTranslations('pool.import')
    const { pool, intake } = result
    return (
        <section
            aria-labelledby="import-result"
            className="grid gap-5"
        >
            <h2
                id="import-result"
                className="display text-3xl"
            >
                {t('result.title', {
                    count: pool.items.length,
                })}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
                <div className="grid content-start gap-3 border border-line p-5">
                    <h3 className="label text-muted-foreground">{t('result.pool')}</h3>
                    <p className="text-sm">
                        {t('result.created', {
                            created: pool.created,
                            updated: pool.updated,
                        })}
                    </p>
                    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1.5 text-sm">
                        {OUTCOMES.map(outcome => (
                            <div
                                key={outcome}
                                className="contents"
                            >
                                <dt className="text-soft">{t(`result.outcomes.${outcome}`)}</dt>
                                <dd className="text-right tabular-nums">{pool.outcomes[outcome] ?? 0}</dd>
                            </div>
                        ))}
                    </dl>
                    <Button
                        asChild
                        size="sm"
                        className="h-11 justify-self-start"
                    >
                        <Link href="/pool">{t('result.open')}</Link>
                    </Button>
                </div>
                <div className="grid content-start gap-3 border border-line p-5">
                    <h3 className="label text-muted-foreground">{t('result.intake')}</h3>
                    <p className="text-sm">
                        {t('result.sent', {
                            sent: intake.sent,
                            kept: intake.kept,
                        })}
                    </p>
                    {intake.runIds.length > 0 && (
                        <ul className="flex flex-wrap gap-2">
                            {intake.runIds.map((runId, index) => (
                                <li key={runId}>
                                    <Link
                                        href={`/vacancies/add?run=${runId}`}
                                        className="inline-flex min-h-11 items-center border border-line px-3 text-sm underline-offset-4 hover:border-foreground hover:underline"
                                    >
                                        {t('result.run', {
                                            number: index + 1,
                                        })}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                    {intake.refused.length > 0 && (
                        <div className="grid gap-1.5">
                            <p className="text-sm text-warn">
                                {t('result.refused', {
                                    count: intake.refused.length,
                                })}
                            </p>
                            <ul className="grid max-h-60 gap-1 overflow-y-auto overscroll-contain text-xs text-soft">
                                {intake.refused.map(row => (
                                    <li key={`${row.number}-${row.reason}`}>
                                        <Badge variant="outline">№{row.number}</Badge> {row.reason}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}
