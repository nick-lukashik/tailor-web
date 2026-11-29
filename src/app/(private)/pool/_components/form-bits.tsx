'use client'

import { cn } from '@/lib/utils'

/**
 * A labelled control with its help and its error under it (the error replaces nothing: both are
 * read with the control through `aria-describedby`). The control gets `id`, `aria-invalid` and
 * `aria-describedby` from `children(props)`.
 */
export function Field({
    id,
    label,
    help,
    error,
    className,
    children,
}: {
    id: string
    label: string
    help?: string
    error?: string | null
    className?: string
    children: (props: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => React.ReactNode
}) {
    const described = [
        help ? `${id}-help` : null,
        error ? `${id}-error` : null,
    ]
        .filter(Boolean)
        .join(' ')
    return (
        <div className={cn('grid content-start gap-1.5', className)}>
            <label
                htmlFor={id}
                className="label text-muted-foreground"
            >
                {label}
            </label>
            {children({
                id,
                ...(error
                    ? {
                          'aria-invalid': true,
                      }
                    : {}),
                ...(described
                    ? {
                          'aria-describedby': described,
                      }
                    : {}),
            })}
            {help && (
                <p
                    id={`${id}-help`}
                    className="text-xs text-muted-foreground"
                >
                    {help}
                </p>
            )}
            {error && (
                <p
                    id={`${id}-error`}
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {error}
                </p>
            )}
        </div>
    )
}

/** Inputs of these forms: 16 px on a phone (no zoom on focus), the kit's height. */
export const CONTROL = 'h-11 text-base md:text-sm'
export const SELECT = 'w-full [&_select]:h-11 [&_select]:text-base md:[&_select]:text-sm'
