'use client'

import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileUpIcon, Loader2Icon } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { type ChangeEvent, useRef, useState } from 'react'
import { agendaApi } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolKeys } from '@/lib/api/pool'
import { type SheetsFile, type SheetsImportResult } from '@/lib/api/types'

/** The body cap of the /api proxy. */
const MAX_FILE_BYTES = 1024 * 1024

type Counts = {
    funnel: number
    interviews: number
    tasks: number
}

/** A sheets file has a funnel with rows, interviews or tasks: what has none of them is said before anything is sent. */
export function asSheetsFile(json: unknown): {
    file: SheetsFile
    counts: Counts
} | null {
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null
    const value = json as {
        funnel?: {
            rows?: unknown
        }
        interviews?: unknown
        tasks?: unknown
    }
    const length = (list: unknown) => (Array.isArray(list) ? list.length : 0)
    const counts = {
        funnel: length(value.funnel?.rows),
        interviews: length(value.interviews),
        tasks: length(value.tasks),
    }
    if (counts.funnel + counts.interviews + counts.tasks === 0) return null
    return {
        file: json as SheetsFile,
        counts,
    }
}

/**
 * The import of the other sheets of the old spreadsheet (a JSON export): the funnel's weeks, the
 * interviews and the mail tasks. Chosen, counted, then sent; what came of it in counts and the rows
 * it could not read.
 */
export function SheetsImport() {
    const t = useTranslations('pool.import.sheets')
    const queryClient = useQueryClient()
    const fileInput = useRef<HTMLInputElement>(null)
    const [chosen, setChosen] = useState<{
        name: string
        file: SheetsFile
        counts: Counts
    } | null>(null)
    const [problem, setProblem] = useState<string | null>(null)

    const start = useMutation({
        mutationKey: [
            ...poolKeys.all,
            'import',
            'sheets',
        ],
        mutationFn: (file: SheetsFile) => agendaApi.importSheets(browserApi, file),
        onSuccess: () => {
            setProblem(null)
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
        },
        onError: error => {
            if (isApiError(error) && error.status === 413) setProblem(t('tooLarge'))
            else if (isApiError(error) && (error.code === 'UNAVAILABLE' || error.code === 'TIMEOUT'))
                setProblem(t('timeout'))
            else
                setProblem(
                    t('failed', {
                        reason:
                            isApiError(error) && error.details.length > 0
                                ? error.details.map(issue => `${issue.path}: ${issue.message}`).join('; ')
                                : error.message,
                    }),
                )
        },
    })

    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        start.reset()
        setChosen(null)
        if (file.size > MAX_FILE_BYTES) return setProblem(t('tooLarge'))
        let json: unknown
        try {
            json = JSON.parse(await file.text())
        } catch {
            return setProblem(t('notJson'))
        }
        const sheets = asSheetsFile(json)
        if (!sheets) return setProblem(t('notSheets'))
        setProblem(null)
        setChosen({
            name: file.name,
            ...sheets,
        })
    }

    return (
        <div className="grid max-w-3xl gap-5 border border-foreground p-5">
            <p className="text-sm text-soft">{t('lead')}</p>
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
                    variant={chosen ? 'outline' : 'default'}
                    disabled={start.isPending}
                    onClick={() => fileInput.current?.click()}
                    className="h-11 whitespace-normal"
                >
                    <FileUpIcon aria-hidden="true" />
                    {chosen ? t('another') : t('choose')}
                </Button>
                {chosen && (
                    <Button
                        type="button"
                        disabled={start.isPending || start.isSuccess}
                        aria-busy={start.isPending || undefined}
                        onClick={() => start.mutate(chosen.file)}
                        className="h-11 whitespace-normal"
                    >
                        {start.isPending && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('start')}
                    </Button>
                )}
            </div>
            {chosen && (
                <p className="grid gap-0.5 text-xs text-muted-foreground">
                    <span className="wrap-anywhere">
                        {t('file', {
                            name: chosen.name,
                        })}
                    </span>
                    <span>{t('rows', chosen.counts)}</span>
                </p>
            )}
            <p
                role="status"
                className={start.isPending ? 'text-sm text-info' : 'sr-only'}
            >
                {start.isPending ? t('running') : ''}
            </p>
            {problem && (
                <p
                    role="alert"
                    className="text-sm wrap-anywhere text-destructive"
                >
                    {problem}
                </p>
            )}
            {start.data && <Result result={start.data} />}
        </div>
    )
}

function Result({ result }: { result: SheetsImportResult }) {
    const t = useTranslations('pool.import.sheets')
    return (
        <section
            aria-labelledby="sheets-result-title"
            className="grid gap-3 border-t border-line pt-4"
        >
            <h3
                id="sheets-result-title"
                className="display text-2xl"
            >
                {t('result.title')}
            </h3>
            <ul className="grid gap-1 text-sm">
                <li>{t('result.funnel', result.funnel)}</li>
                <li>{t('result.interviews', result.interviews)}</li>
                <li>{t('result.tasks', result.tasks)}</li>
                <li>
                    {t('result.applications', {
                        count: result.applicationsCreated,
                    })}
                </li>
                <li>
                    {t('result.linked', {
                        count: result.tasksLinked,
                    })}
                </li>
                <li>
                    {t('result.moved', {
                        count: result.statusesMoved,
                    })}
                </li>
            </ul>
            {result.problems.length > 0 && (
                <div className="grid gap-1.5">
                    <h4 className="label text-muted-foreground">{t('result.problems')}</h4>
                    <ul className="grid gap-1 text-xs text-soft">
                        {result.problems.map(problem => (
                            <li
                                key={`${problem.sheet}-${problem.row}-${problem.problem}`}
                                className="wrap-anywhere"
                            >
                                {problem.row === null
                                    ? t('result.problemSheet', {
                                          sheet: t(`result.sheets.${problem.sheet}`),
                                          problem: problem.problem,
                                      })
                                    : t('result.problemRow', {
                                          sheet: t(`result.sheets.${problem.sheet}`),
                                          row: problem.row,
                                          problem: problem.problem,
                                      })}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <div className="flex flex-wrap gap-3">
                <Button
                    asChild
                    variant="outline"
                    className="h-11"
                >
                    <Link href="/today">{t('result.toToday')}</Link>
                </Button>
                <Button
                    asChild
                    variant="outline"
                    className="h-11"
                >
                    <Link href="/pool/funnel">{t('result.toFunnel')}</Link>
                </Button>
            </div>
        </section>
    )
}
