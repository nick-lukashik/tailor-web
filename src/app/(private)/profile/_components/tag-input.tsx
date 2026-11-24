'use client'

import { XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type ClipboardEvent, type KeyboardEvent, useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * A list of short strings as chips with a field to add more: Enter or a comma adds
 * what is typed, a pasted line is split at commas and line breaks, Backspace in the
 * empty field takes the last chip back into it. In the kit's style (square, 1px);
 * the kit has no such control.
 */
export function TagInput({
    id,
    label,
    value,
    onChange,
    max,
    maxLength,
    disabled,
    invalid,
    describedBy,
}: {
    id: string
    label: string
    value: string[]
    onChange: (next: string[]) => void
    max: number
    maxLength: number
    disabled?: boolean
    invalid?: boolean
    describedBy?: string
}) {
    const t = useTranslations('profile.controls')
    const [text, setText] = useState('')
    const full = value.length >= max

    const add = (raw: string) => {
        const parts = raw
            .split(/[,\n]/)
            .map(part => part.trim())
            .filter(part => part !== '')
        if (parts.length === 0) return false
        const next = [
            ...value,
        ]
        for (const part of parts) if (!next.includes(part) && next.length < max) next.push(part)
        if (next.length !== value.length) onChange(next)
        return true
    }

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter' || event.key === ',') {
            // Enter must never submit or leave the field half-typed.
            event.preventDefault()
            if (add(text)) setText('')
        } else if (event.key === 'Backspace' && text === '' && value.length > 0) {
            event.preventDefault()
            setText(value.at(-1) ?? '')
            onChange(value.slice(0, -1))
        }
    }

    const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
        const pasted = event.clipboardData.getData('text')
        if (!/[,\n]/.test(pasted)) return
        event.preventDefault()
        add(`${text}${pasted}`)
        setText('')
    }

    return (
        <div
            data-slot="tag-input"
            aria-invalid={invalid || undefined}
            className={cn(
                'flex min-h-11 w-full flex-wrap items-center gap-1.5 border border-input px-2 py-1.5 focus-within:border-ring focus-within:ring-1 focus-within:ring-ring',
                invalid && 'border-destructive ring-1 ring-destructive',
                disabled && 'opacity-50',
            )}
        >
            {value.length > 0 && (
                <ul
                    aria-label={t('tagList', {
                        label,
                    })}
                    className="contents"
                >
                    {value.map(tag => (
                        <li
                            key={tag}
                            className="inline-flex h-7 max-w-full items-center border border-line text-xs text-soft pointer-coarse:h-11"
                        >
                            <span className="truncate px-2">{tag}</span>
                            <button
                                type="button"
                                disabled={disabled}
                                onClick={() => onChange(value.filter(item => item !== tag))}
                                aria-label={t('tagRemove', {
                                    tag,
                                })}
                                className="grid size-7 shrink-0 place-items-center pointer-coarse:size-11 border-l border-line text-muted-foreground hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:outline-ring"
                            >
                                <XIcon
                                    aria-hidden="true"
                                    className="size-3"
                                />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <input
                id={id}
                name={id}
                type="text"
                value={text}
                disabled={disabled || full}
                maxLength={maxLength}
                autoComplete="off"
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                placeholder={full ? undefined : t('tagAdd')}
                onChange={event => setText(event.target.value)}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                onBlur={() => {
                    if (add(text)) setText('')
                }}
                className="h-7 min-w-32 flex-1 bg-transparent px-1 text-base outline-none md:text-sm placeholder:text-muted-foreground disabled:cursor-not-allowed"
            />
        </div>
    )
}
