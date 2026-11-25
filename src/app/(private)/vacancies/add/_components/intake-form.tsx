'use client'

import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type ChangeEvent, type FormEvent, useId, useRef, useState } from 'react'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { type IntakeProgress } from '@/lib/api/types'
import { vacanciesApi, vacancyKeys } from '@/lib/api/vacancies'
import { cn } from '@/lib/utils'
import { INTAKE_MAX, parseLinks, TEXT_MAX } from '@/lib/vacancies/intake'

type Mode = 'links' | 'text' | 'file'
const MODES: Mode[] = [
    'links',
    'text',
    'file',
]
/** The /api proxy's cap: a larger file cannot be sent anyway. */
const MAX_FILE_BYTES = 1024 * 1024

/**
 * What a person adds: links (one per line, a batch at once), the text of one vacancy
 * (with its link when there is one), or a JSON file of the old format. Lines that are
 * not links are named and left out, the rest goes.
 */
export function IntakeForm({ onStarted }: { onStarted: (progress: IntakeProgress) => void }) {
    const t = useTranslations('vacancies.add')
    const id = useId()
    const queryClient = useQueryClient()
    const fileInput = useRef<HTMLInputElement>(null)
    const [mode, setMode] = useState<Mode>('links')
    const [links, setLinks] = useState('')
    const [text, setText] = useState('')
    const [textLink, setTextLink] = useState('')
    const [fileName, setFileName] = useState<string | null>(null)
    const [problem, setProblem] = useState<string | null>(null)

    const parsed = parseLinks(links)
    const start = useMutation({
        mutationKey: [
            ...vacancyKeys.all,
            'intake',
        ],
        mutationFn: (job: () => Promise<IntakeProgress>) => job(),
        onSuccess: progress => {
            void queryClient.invalidateQueries({
                queryKey: vacancyKeys.runs(),
            })
            setProblem(null)
            if (mode === 'links') setLinks('')
            if (mode === 'text') {
                setText('')
                setTextLink('')
            }
            setFileName(null)
            onStarted(progress)
        },
        onError: error => {
            if (isApiError(error) && error.status === 413) setProblem(t('errors.tooLarge'))
            else if (isApiError(error) && error.code === 'VALIDATION_FAILED')
                setProblem(
                    t('errors.refused', {
                        details: error.details.map(issue => issue.message).join('; ') || error.message,
                    }),
                )
            else setProblem(t('errors.failed'))
        },
    })

    const submit = (event: FormEvent) => {
        event.preventDefault()
        if (mode === 'links') {
            if (parsed.links.length === 0) return setProblem(t('errors.noLinks'))
            if (parsed.links.length > INTAKE_MAX)
                return setProblem(
                    t('errors.tooMany', {
                        max: INTAKE_MAX,
                    }),
                )
            start.mutate(() =>
                vacanciesApi.intake(browserApi, {
                    items: parsed.links.map(url => ({
                        url,
                    })),
                }),
            )
        } else if (mode === 'text') {
            if (text.trim() === '') return setProblem(t('errors.noText'))
            const link = textLink.trim()
            if (link && parseLinks(link).links[0] !== link) return setProblem(t('errors.badLink'))
            start.mutate(() =>
                vacanciesApi.intake(browserApi, {
                    items: [
                        {
                            text,
                            ...(link
                                ? {
                                      url: link,
                                  }
                                : {}),
                        },
                    ],
                }),
            )
        } else fileInput.current?.click()
    }

    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setFileName(file.name)
        if (file.size > MAX_FILE_BYTES) return setProblem(t('errors.tooLarge'))
        let json: unknown
        try {
            json = JSON.parse(await file.text())
        } catch {
            return setProblem(t('errors.notJson'))
        }
        setProblem(null)
        start.mutate(() => vacanciesApi.importFile(browserApi, json))
    }

    const pending = start.isPending
    return (
        <form
            onSubmit={submit}
            className="grid gap-5 border border-foreground p-5"
        >
            <fieldset className="flex flex-wrap">
                <legend className="sr-only">{t('modeLabel')}</legend>
                {MODES.map(item => (
                    <button
                        key={item}
                        type="button"
                        aria-pressed={mode === item}
                        onClick={() => {
                            setMode(item)
                            setProblem(null)
                        }}
                        className="label -mr-px h-11 border border-foreground px-4 text-[0.6875rem] tracking-[0.1em] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-foreground aria-pressed:text-background"
                    >
                        {t(`modes.${item}`)}
                    </button>
                ))}
            </fieldset>

            {mode === 'links' && (
                <div className="grid gap-2">
                    <label
                        htmlFor={`${id}-links`}
                        className="label text-muted-foreground"
                    >
                        {t('links.label')}
                    </label>
                    <Textarea
                        id={`${id}-links`}
                        name="links"
                        value={links}
                        rows={6}
                        spellCheck={false}
                        placeholder={t('links.placeholder')}
                        aria-describedby={`${id}-links-help`}
                        onChange={event => {
                            setLinks(event.target.value)
                            setProblem(null)
                        }}
                        className="max-h-[60dvh] min-h-36 overflow-y-auto px-3.5 font-mono text-base leading-relaxed md:text-sm"
                    />
                    <p
                        id={`${id}-links-help`}
                        className="text-xs text-muted-foreground"
                    >
                        {t('links.help', {
                            count: parsed.links.length,
                        })}
                    </p>
                    {parsed.rejected.length > 0 && (
                        <p className="text-xs text-warn">
                            {t('links.rejected', {
                                count: parsed.rejected.length,
                                lines: parsed.rejected.slice(0, 3).join(', '),
                            })}
                        </p>
                    )}
                </div>
            )}

            {mode === 'text' && (
                <div className="grid gap-4">
                    <div className="grid gap-2">
                        <label
                            htmlFor={`${id}-text`}
                            className="label text-muted-foreground"
                        >
                            {t('text.label')}
                        </label>
                        <Textarea
                            id={`${id}-text`}
                            name="text"
                            value={text}
                            rows={10}
                            maxLength={TEXT_MAX}
                            placeholder={t('text.placeholder')}
                            aria-describedby={`${id}-text-help`}
                            onChange={event => {
                                setText(event.target.value)
                                setProblem(null)
                            }}
                            className="max-h-[60dvh] min-h-48 overflow-y-auto px-3.5 text-base leading-relaxed md:text-sm"
                        />
                        <p
                            id={`${id}-text-help`}
                            className="text-xs text-muted-foreground"
                        >
                            {t('text.help')}
                        </p>
                    </div>
                    <div className="grid gap-2">
                        <label
                            htmlFor={`${id}-text-link`}
                            className="label text-muted-foreground"
                        >
                            {t('text.link')}
                        </label>
                        <Input
                            id={`${id}-text-link`}
                            name="url"
                            type="url"
                            inputMode="url"
                            value={textLink}
                            spellCheck={false}
                            autoComplete="url"
                            placeholder="https://…"
                            onChange={event => setTextLink(event.target.value)}
                        />
                    </div>
                </div>
            )}

            {mode === 'file' && (
                <div className="grid gap-2">
                    <p className="text-sm text-soft">{t('file.help')}</p>
                    <input
                        ref={fileInput}
                        type="file"
                        accept="application/json,.json"
                        // Opened by the button below; out of the tab order and the accessibility tree.
                        className="hidden"
                        aria-label={t('file.label')}
                        onChange={onFile}
                    />
                    {fileName && (
                        <p className="text-xs text-muted-foreground">
                            {t('file.chosen', {
                                name: fileName,
                            })}
                        </p>
                    )}
                </div>
            )}

            {problem && (
                <p
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {problem}
                </p>
            )}

            <div className={cn('flex flex-wrap items-center gap-3')}>
                <Button
                    type="submit"
                    disabled={pending}
                    aria-busy={pending || undefined}
                    className="min-w-44"
                >
                    {pending && (
                        <Loader2Icon
                            aria-hidden="true"
                            className="animate-spin motion-reduce:animate-none"
                        />
                    )}
                    {mode === 'file' ? t('file.choose') : t('submit')}
                </Button>
                <p className="text-xs text-muted-foreground">{t('note')}</p>
            </div>
        </form>
    )
}
