'use client'

import { Button } from '@nick-lukashik/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@nick-lukashik/ui/dialog'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { useQueryClient } from '@tanstack/react-query'
import { XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type ChangeEvent, useId, useRef, useState } from 'react'
import { browserApi } from '@/lib/api/browser'
import { profileQueries } from '@/lib/api/profile'
import { type ProfileDocument } from '@/lib/api/types'
import { SECTIONS } from '@/lib/profile/document'
import { type ImportError, type ImportPlan, parseImport, planImport } from '@/lib/profile/import'
import { type Issue } from '@/lib/profile/issues'
import { cn } from '@/lib/utils'

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/** The /api proxy's cap: a larger document cannot be saved anyway. */
const MAX_BYTES = 1024 * 1024

type Checked =
    | {
          kind: 'plan'
          plan: ImportPlan
          issues: Issue[]
      }
    | {
          kind: 'error'
          error: ImportError | 'tooLarge'
          detail?: string
      }

/**
 * A profile from a JSON file or pasted text. "Check" shows, section by section,
 * what would change in the form; "Load" puts it there as unsaved changes. The
 * backend validates on save; what it would refuse is only announced here.
 */
export function ImportDialog({
    open,
    onOpenChange,
    current,
    onApply,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    current: ProfileDocument
    onApply: (plan: ImportPlan) => void
}) {
    const t = useTranslations('profile')
    const id = useId()
    const fileInput = useRef<HTMLInputElement>(null)
    const [text, setText] = useState('')
    const [fileName, setFileName] = useState<string | null>(null)
    const [checked, setChecked] = useState<Checked | null>(null)
    const queryClient = useQueryClient()
    const [checking, setChecking] = useState(false)

    const check = async (source: string) => {
        if (
            new Blob([
                source,
            ]).size > MAX_BYTES
        ) {
            setChecked({
                kind: 'error',
                error: 'tooLarge',
            })
            return
        }
        const parsed = parseImport(source)
        if (!parsed.ok) {
            setChecked({
                kind: 'error',
                error: parsed.error,
                detail: parsed.detail,
            })
            return
        }
        setChecking(true)
        try {
            // The backend's JSON Schema, read only here: the defaults it would fill in, so "no changes" is
            // true, and what it would refuse. Without it the save still says what is wrong.
            const [{ normalizeImport }, schema] = await Promise.all([
                import('@/lib/profile/normalize'),
                queryClient.query(profileQueries.schema(browserApi)).catch(() => null),
            ])
            const normalized = normalizeImport(parsed.value, isRecord(schema) ? schema : null)
            setChecked({
                kind: 'plan',
                plan: planImport(current, normalized.value),
                issues: normalized.issues,
            })
        } finally {
            setChecking(false)
        }
    }

    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setFileName(file.name)
        if (file.size > MAX_BYTES) {
            setText('')
            setChecked({
                kind: 'error',
                error: 'tooLarge',
            })
            return
        }
        const content = await file.text()
        setText(content)
        await check(content)
    }

    const close = (next: boolean) => {
        onOpenChange(next)
        if (!next) {
            setText('')
            setFileName(null)
            setChecked(null)
        }
    }

    const plan = checked?.kind === 'plan' ? checked.plan : null
    return (
        <Dialog
            open={open}
            onOpenChange={close}
        >
            <DialogContent
                showCloseButton={false}
                className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto overscroll-contain sm:max-w-2xl"
            >
                <DialogHeader className="pr-10">
                    <DialogTitle>{t('import.title')}</DialogTitle>
                    <DialogDescription>{t('import.lead')}</DialogDescription>
                </DialogHeader>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => close(false)}
                    aria-label={t('import.close')}
                    className="absolute top-4 right-4"
                >
                    <XIcon aria-hidden="true" />
                </Button>
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInput.current?.click()}
                    >
                        {t('import.file')}
                    </Button>
                    <input
                        ref={fileInput}
                        type="file"
                        accept="application/json,.json"
                        className="sr-only"
                        tabIndex={-1}
                        aria-label={t('import.fileLabel')}
                        onChange={onFile}
                    />
                    {fileName && (
                        <span className="min-w-0 truncate text-xs text-muted-foreground">
                            {t('import.fileChosen', {
                                name: fileName,
                            })}
                        </span>
                    )}
                </div>
                <div className="grid gap-2">
                    <label
                        htmlFor={`${id}-text`}
                        className="label text-muted-foreground"
                    >
                        {t('import.paste')}
                    </label>
                    <Textarea
                        id={`${id}-text`}
                        value={text}
                        spellCheck={false}
                        rows={6}
                        onChange={event => {
                            setText(event.target.value)
                            setFileName(null)
                            setChecked(null)
                        }}
                        className="max-h-48 min-h-32 px-3.5 font-mono text-base md:text-xs"
                    />
                </div>
                <div
                    aria-live="polite"
                    className="grid gap-3"
                >
                    {checked?.kind === 'error' && (
                        <p
                            role="alert"
                            className="text-sm text-destructive"
                        >
                            {t(`import.error.${checked.error}`, {
                                detail: checked.detail ?? '',
                            })}
                        </p>
                    )}
                    {plan && checked?.kind === 'plan' && (
                        <>
                            <h3 className="label text-muted-foreground">{t('import.preview')}</h3>
                            <ul className="grid border border-line sm:grid-cols-2">
                                {SECTIONS.map(section => {
                                    const change = plan.sections[section]
                                    return (
                                        <li
                                            key={section}
                                            className="flex items-baseline justify-between gap-3 border-b border-line px-3 py-2 text-sm sm:odd:border-r"
                                        >
                                            <span className={cn(change !== 'changed' && 'text-muted-foreground')}>
                                                {t(`sections.${section}.title`)}
                                            </span>
                                            <span
                                                className={cn(
                                                    'text-right text-xs',
                                                    change === 'changed'
                                                        ? 'font-bold text-signal'
                                                        : 'text-muted-foreground',
                                                )}
                                            >
                                                {t(`import.${change}`)}
                                            </span>
                                        </li>
                                    )
                                })}
                            </ul>
                            <p className="text-xs text-muted-foreground">{t('import.absentNote')}</p>
                            {plan.unknownKeys.length > 0 && (
                                <p className="text-sm text-warn">
                                    {t('import.unknown', {
                                        keys: plan.unknownKeys.join(', '),
                                    })}
                                </p>
                            )}
                            {checked.issues.length > 0 && (
                                <p className="text-sm text-warn">
                                    {t('import.issues', {
                                        count: checked.issues.length,
                                    })}
                                </p>
                            )}
                            {plan.changed === 0 && <p className="text-sm text-soft">{t('import.nothing')}</p>}
                        </>
                    )}
                </div>
                <DialogFooter>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => close(false)}
                        className="h-11"
                    >
                        {t('import.cancel')}
                    </Button>
                    {plan ? (
                        <Button
                            type="button"
                            size="sm"
                            disabled={plan.changed === 0}
                            onClick={() => {
                                onApply(plan)
                                close(false)
                            }}
                            className="h-11"
                        >
                            {t('import.apply')}
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            size="sm"
                            disabled={checking}
                            onClick={() => check(text)}
                            className="h-11"
                        >
                            {t('import.check')}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
