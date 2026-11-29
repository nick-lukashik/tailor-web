'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, PencilIcon, Undo2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolApi, poolKeys } from '@/lib/api/pool'
import { type EditPackInput, type Pack, type PackList } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { CopyButton } from './copy-button'

/** Saves the person's own text or answer (an empty one restores Tailor's) and puts the pack back in the cache. */
export function usePackEdit(applicationId: string, packId: string) {
    const t = useTranslations('pool.pack')
    const queryClient = useQueryClient()
    return useMutation({
        mutationKey: [
            ...poolKeys.packs(applicationId),
            packId,
            'edit',
        ],
        mutationFn: (edit: EditPackInput) => poolApi.editPack(browserApi, applicationId, packId, edit),
        onSuccess: (pack: Pack, edit) => {
            queryClient.setQueryData<PackList>(poolKeys.packs(applicationId), list =>
                list
                    ? {
                          items: list.items.map(item => (item.id === pack.id ? pack : item)),
                      }
                    : list,
            )
            toast.success(edit.text.trim() === '' ? t('restored') : t('saved'))
        },
        onError: error => toast.error(isApiError(error) && error.status === 409 ? t('notReady') : t('saveFailed')),
    })
}

/**
 * A text of the pack with what can be done to it: copy, edit in place (Save / Cancel; Ctrl+Enter
 * saves, Escape cancels), and restore Tailor's own once edited. `name` says what it is for the
 * buttons' accessible names ("Copy: Cover letter").
 */
export function EditableText({
    value,
    edited,
    name,
    onSave,
    saving,
    multiline = true,
    placeholder,
    className,
    children,
}: {
    value: string
    edited: boolean
    name: string
    onSave: (text: string) => Promise<unknown>
    saving: boolean
    multiline?: boolean
    /** What stands in place of an empty text: what the person should do. */
    placeholder?: React.ReactNode
    className?: string
    /** Extra actions beside copy and edit. */
    children?: React.ReactNode
}) {
    const t = useTranslations('pool.pack')
    const id = useId()
    const [draft, setDraft] = useState<string | null>(null)
    const save = async () => {
        if (draft === null) return
        try {
            await onSave(draft.trim())
            setDraft(null)
        } catch {
            // The toast has said it; the draft stays for another try.
        }
    }
    if (draft !== null)
        return (
            <div className="grid gap-2">
                <label
                    htmlFor={`${id}-edit`}
                    className="sr-only"
                >
                    {t('editLabel', {
                        what: name,
                    })}
                </label>
                <Textarea
                    id={`${id}-edit`}
                    value={draft}
                    rows={multiline ? Math.min(14, Math.max(3, draft.split('\n').length + 1)) : 2}
                    onChange={event => setDraft(event.target.value)}
                    onKeyDown={event => {
                        if (event.key === 'Escape') setDraft(null)
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault()
                            void save()
                        }
                    }}
                    aria-describedby={`${id}-hint`}
                    // The person just asked to edit this text: the field takes the focus.
                    autoFocus
                    className="text-base md:text-sm"
                />
                <p
                    id={`${id}-hint`}
                    className="text-xs text-muted-foreground"
                >
                    {t('emptyRestores')}
                </p>
                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        size="sm"
                        disabled={saving}
                        aria-busy={saving || undefined}
                        onClick={() => void save()}
                        aria-label={t('saveFor', {
                            what: name,
                        })}
                        className="h-11"
                    >
                        {saving && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {t('save')}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDraft(null)}
                        className="h-11"
                    >
                        {t('cancel')}
                    </Button>
                </div>
            </div>
        )
    const extras = edited || children
    return (
        <div className="grid gap-2">
            {/* On a phone the actions of a long text go under it, which keeps the full width. */}
            <div className={multiline ? 'grid gap-1 sm:flex sm:items-start' : 'flex items-start gap-1'}>
                {value || !placeholder ? (
                    <p
                        className={cn(
                            'min-w-0 flex-1 pt-2.5 text-sm wrap-anywhere whitespace-pre-wrap',
                            value ? 'text-foreground' : 'text-muted-foreground',
                            className,
                        )}
                    >
                        {value || t('empty')}
                    </p>
                ) : (
                    <div className="min-w-0 flex-1 pt-2.5">{placeholder}</div>
                )}
                <div className={cn('flex gap-1', multiline && '-ml-3 sm:ml-0')}>
                    {value && (
                        <CopyButton
                            text={value}
                            label={t('copyFor', {
                                what: name,
                            })}
                        />
                    )}
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setDraft(value)}
                        aria-label={t('editFor', {
                            what: name,
                        })}
                        className="size-11 shrink-0"
                    >
                        <PencilIcon aria-hidden="true" />
                    </Button>
                </div>
            </div>
            {extras && (
                <div className="flex flex-wrap items-center gap-2">
                    {edited && <Badge variant="info">{t('edited')}</Badge>}
                    {edited && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={saving}
                            onClick={() => void onSave('').catch(() => undefined)}
                            aria-label={t('restoreFor', {
                                what: name,
                            })}
                            className="h-11 md:h-9"
                        >
                            <Undo2Icon aria-hidden="true" />
                            {t('restore')}
                        </Button>
                    )}
                    {children}
                </div>
            )}
        </div>
    )
}
