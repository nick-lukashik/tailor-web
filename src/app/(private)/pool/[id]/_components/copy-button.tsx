'use client'

import { Button } from '@nick-lukashik/ui/button'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

/**
 * Copies a text and says so: the icon turns into a tick for a moment and a toast is announced.
 * `label` names what is copied for screen readers ("Copy the answer: Email"); with `children`
 * the button shows words, without them it is an icon button (44 px under a finger).
 */
export function CopyButton({
    text,
    label,
    children,
    variant = 'ghost',
    disabled,
}: {
    text: string
    label: string
    children?: React.ReactNode
    variant?: 'default' | 'outline' | 'ghost'
    disabled?: boolean
}) {
    const t = useTranslations('pool.pack')
    const [copied, setCopied] = useState(false)
    useEffect(() => {
        if (!copied) return
        const timer = setTimeout(() => setCopied(false), 1500)
        return () => clearTimeout(timer)
    }, [
        copied,
    ])
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            toast.success(t('copied'))
        } catch {
            toast.error(t('copyFailed'))
        }
    }
    const icon = copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />
    return (
        <Button
            type="button"
            variant={variant}
            size={children ? 'sm' : 'icon'}
            disabled={disabled}
            onClick={copy}
            aria-label={children ? undefined : label}
            className={children ? 'h-11' : 'size-11 shrink-0'}
        >
            {icon}
            {children}
        </Button>
    )
}
