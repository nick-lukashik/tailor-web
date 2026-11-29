'use client'

import { Button } from '@nick-lukashik/ui/button'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, PlusIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type ReactNode } from 'react'
import { toast } from 'sonner'
import { type FieldSpec } from '@/lib/profile/form-spec'
import { hasIssueUnder, messagesAt } from '@/lib/profile/issues'
import { asText, getIn, joinPath, removal, swap } from '@/lib/profile/paths'
import { cn } from '@/lib/utils'
import { fieldId } from './editor-state'
import { Fields } from './fields'
import { useFieldText, useForm } from './form-context'
import { ItemBadges, useItemName } from './item-badges'

type ListSpec = Extract<
    FieldSpec,
    {
        kind: 'list'
    }
>

/** Focus goes with the thing that moved: the same button of the item at its new place, or its neighbour at an edge. */
function focusLater(...ids: string[]) {
    setTimeout(() => {
        for (const id of ids) {
            const element = document.getElementById(id)
            if (element instanceof HTMLButtonElement && !element.disabled) {
                element.focus()
                return
            }
        }
    }, 0)
}

/** 36px for a mouse, 44px under a finger. */
const control = 'pointer-coarse:size-11'

/** Move up, move down, remove: the controls of one item of a list. */
export function ItemControls({
    listPath,
    items,
    index,
    name,
    canMoveUp = index > 0,
    canMoveDown = index < items.length - 1,
    onMove,
}: {
    listPath: string
    items: unknown[]
    index: number
    /** What the item is called, for the buttons' accessible names. */
    name: string
    canMoveUp?: boolean
    canMoveDown?: boolean
    /** Replaces the default "swap with the neighbour" (a grouped list moves within its group). */
    onMove?: (direction: -1 | 1) => void
}) {
    const { dispatch, readOnly } = useForm()
    const t = useTranslations('profile.controls')
    const undo = useTranslations('profile.undo')
    const itemId = fieldId(joinPath(listPath, index))
    const remove = () => {
        const removed = items[index]
        dispatch({
            type: 'list',
            path: listPath,
            value: items.filter((_, at) => at !== index),
            map: removal(index),
        })
        // Nothing is asked before a removal; it can be taken back for a while instead.
        toast(
            undo('removed', {
                name,
            }),
            {
                duration: 10_000,
                action: {
                    label: undo('action'),
                    onClick: () =>
                        dispatch({
                            type: 'insert',
                            path: listPath,
                            index,
                            value: removed,
                        }),
                },
            },
        )
    }
    const move = (direction: -1 | 1) => {
        if (onMove) return onMove(direction)
        const target = index + direction
        const next = [
            ...items,
        ]
        next[index] = items[target]
        next[target] = items[index]
        dispatch({
            type: 'list',
            path: listPath,
            value: next,
            map: swap(index, target),
        })
        const moved = fieldId(joinPath(listPath, target))
        focusLater(`${moved}-${direction < 0 ? 'up' : 'down'}`, `${moved}-${direction < 0 ? 'down' : 'up'}`)
    }
    if (readOnly) return null
    return (
        <div className="flex shrink-0 items-center">
            <Button
                id={`${itemId}-up`}
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={!canMoveUp}
                className={control}
                onClick={() => move(-1)}
                aria-label={t('moveUpItem', {
                    name,
                })}
                title={t('moveUp')}
            >
                <ArrowUpIcon aria-hidden="true" />
            </Button>
            <Button
                id={`${itemId}-down`}
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={!canMoveDown}
                className={control}
                onClick={() => move(1)}
                aria-label={t('moveDownItem', {
                    name,
                })}
                title={t('moveDown')}
            >
                <ArrowDownIcon aria-hidden="true" />
            </Button>
            <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={remove}
                aria-label={t('removeItem', {
                    name,
                })}
                title={t('remove')}
                className={cn(control, 'hover:text-destructive')}
            >
                <XIcon aria-hidden="true" />
            </Button>
        </div>
    )
}

/** Keys an item without a title is named by: what the person typed first, a chosen option last. */
const nameKeys = (fields: FieldSpec[]) =>
    [
        ...fields.filter(field => field.kind === 'text' || field.kind === 'area'),
        ...fields.filter(field => field.kind === 'select'),
    ].map(field => field.key)

/** The words a closed card is known by: the first of `keys` that has a value, then the next as a note. */
export function itemTitle(
    item: unknown,
    keys: string[] = [],
): {
    title: string
    note: string
} {
    const values = keys.map(key => asText(getIn(item, key))).filter(value => value !== '')
    return {
        title: values[0] ?? '',
        note: values[1] ?? '',
    }
}

/**
 * One item of a list as a card that opens: a header (name, note, badges) that is
 * the button, the item's controls, and its fields when open.
 */
export function ItemCard({
    path,
    title,
    note,
    badges,
    controls,
    children,
}: {
    path: string
    title: string
    note?: string
    badges?: ReactNode
    controls?: ReactNode
    children: ReactNode
}) {
    const { dispatch, issues, open } = useForm()
    const t = useTranslations('profile.controls')
    const id = fieldId(path)
    const isOpen = open.includes(path)
    const broken = hasIssueUnder(issues, path)
    const errors = messagesAt(issues, path)
    return (
        <li
            data-slot="item-card"
            data-open={isOpen || undefined}
            className={cn('border-t border-line first:border-t-0', isOpen && 'bg-secondary/40')}
        >
            <div className="flex items-center gap-2 py-1 pr-1 pl-4">
                <button
                    id={id}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`${id}-body`}
                    onClick={() =>
                        dispatch({
                            type: 'toggle',
                            path,
                        })
                    }
                    className="group/card flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                    <ChevronDownIcon
                        aria-hidden="true"
                        className={cn('size-4 shrink-0 text-muted-foreground', !isOpen && '-rotate-90')}
                    />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                        <span
                            className={cn(
                                'truncate text-sm font-bold group-hover/card:underline group-hover/card:underline-offset-4',
                                title === '' && 'font-normal text-muted-foreground',
                            )}
                        >
                            {title || t('untitled')}
                        </span>
                        {note && <span className="truncate text-xs text-muted-foreground">{note}</span>}
                    </span>
                    {broken && (
                        <TriangleAlertIcon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-destructive"
                        />
                    )}
                    {badges && <span className="hidden shrink-0 flex-wrap justify-end gap-1.5 sm:flex">{badges}</span>}
                </button>
                {controls}
            </div>
            <div
                id={`${id}-body`}
                hidden={!isOpen}
                className="border-t border-line px-4 pt-5 pb-6"
            >
                {errors.length > 0 && (
                    <p
                        role="alert"
                        className="mb-4 text-xs text-destructive"
                    >
                        {errors.join(' · ')}
                    </p>
                )}
                {isOpen ? children : null}
            </div>
        </li>
    )
}

/** The head of a list: its name, hint, the backend's message about the list itself and the "add" button. */
export function ListHead({
    path,
    textKey: key,
    count,
    max,
    onAdd,
    hideLabel,
}: {
    path: string
    textKey: string
    count: number
    max: number
    onAdd: () => void
    /** A section that is one list already has its name as the section's title. */
    hideLabel?: boolean
}) {
    const { issues, readOnly } = useForm()
    const text = useFieldText()
    const t = useTranslations('profile.controls')
    const help = text.help(key)
    const errors = messagesAt(issues, path)
    return (
        <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className={cn('flex items-baseline gap-3', hideLabel && 'sr-only')}>
                    <h3 className="text-sm font-bold">{text.label(key)}</h3>
                    {count > 0 && (
                        <span className="label text-muted-foreground">
                            {count >= max
                                ? t('limit', {
                                      count,
                                      max,
                                  })
                                : count}
                        </span>
                    )}
                </div>
                {!readOnly && (
                    <Button
                        id={fieldId(path)}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={count >= max}
                        onClick={onAdd}
                        className={cn(hideLabel && 'ml-auto')}
                    >
                        <PlusIcon aria-hidden="true" />
                        {text.add(key) ?? t('add')}
                    </Button>
                )}
            </div>
            {help && !hideLabel && <p className="text-xs leading-normal text-muted-foreground">{help}</p>}
            {errors.length > 0 && (
                <p
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {errors.join(' · ')}
                </p>
            )}
        </div>
    )
}

/** A repeatable item: add, remove, move up, move down. Short items are rows, long ones cards that open. */
export function ItemList({
    spec,
    path,
    textKey: key,
    value,
}: {
    spec: ListSpec
    path: string
    textKey: string
    value: unknown[]
}) {
    const { dispatch } = useForm()
    const text = useFieldText()
    const t = useTranslations('profile.controls')
    const root = spec.key === ''
    const add = () => {
        const at = value.length
        dispatch({
            type: 'list',
            path,
            value: [
                ...value,
                spec.blank(),
            ],
            open: spec.layout === 'cards' ? joinPath(path, at) : undefined,
        })
        // The first control of the new item.
        const first = spec.fields[0]
        if (first)
            setTimeout(() => document.getElementById(fieldId(joinPath(joinPath(path, at), first.key)))?.focus(), 0)
    }
    const named = useItemName(key)
    const nameOf = (item: unknown, index: number) =>
        named(item)?.title
        || itemTitle(item, spec.title ?? nameKeys(spec.fields)).title
        || t('item', {
            number: index + 1,
        })

    return (
        <section
            aria-label={text.label(key)}
            className={cn('grid min-w-0 gap-3 md:col-span-6', !root && 'border-t border-line pt-4')}
        >
            <ListHead
                path={path}
                textKey={key}
                count={value.length}
                max={spec.max}
                onAdd={add}
                hideLabel={root && spec.layout === 'cards'}
            />
            {value.length === 0 ? (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">
                    {t('listEmpty')}
                </p>
            ) : spec.layout === 'cards' ? (
                <ul className="border border-foreground">
                    {value.map((item, index) => {
                        const itemPath = joinPath(path, index)
                        const { title, note } = named(item) ?? itemTitle(item, spec.title)
                        return (
                            <ItemCard
                                // biome-ignore lint/suspicious/noArrayIndexKey: items have no stable identity (ids are edited)
                                key={index}
                                path={itemPath}
                                title={title}
                                note={note}
                                badges={
                                    <ItemBadges
                                        list={key}
                                        item={item}
                                    />
                                }
                                controls={
                                    <ItemControls
                                        listPath={path}
                                        items={value}
                                        index={index}
                                        name={nameOf(item, index)}
                                    />
                                }
                            >
                                <Fields
                                    specs={spec.fields}
                                    base={itemPath}
                                    textBase={key}
                                    value={item}
                                />
                            </ItemCard>
                        )
                    })}
                </ul>
            ) : (
                <ul className="grid gap-3 md:gap-0">
                    {value.map((item, index) => {
                        const itemPath = joinPath(path, index)
                        return (
                            <li
                                // biome-ignore lint/suspicious/noArrayIndexKey: items have no stable identity (ids are edited)
                                key={index}
                                id={fieldId(itemPath)}
                                tabIndex={-1}
                                className="flex flex-col gap-2 border border-line p-3 md:flex-row md:items-start md:border-0 md:p-0 md:py-1.5"
                            >
                                <Fields
                                    specs={spec.fields}
                                    base={itemPath}
                                    textBase={key}
                                    value={item}
                                    quiet={index > 0}
                                    row
                                    className="w-full min-w-0 flex-1 gap-y-3 md:w-auto md:gap-y-2"
                                />
                                <div
                                    className={cn(
                                        'order-first self-end md:order-none md:self-auto md:pt-0.5',
                                        index === 0 && 'md:pt-7',
                                    )}
                                >
                                    <ItemControls
                                        listPath={path}
                                        items={value}
                                        index={index}
                                        name={nameOf(item, index)}
                                    />
                                </div>
                            </li>
                        )
                    })}
                </ul>
            )}
        </section>
    )
}

/** A list of sentences or paragraphs: each in its own field, in order. */
export function LinesField({
    spec,
    path,
    textKey: key,
    value,
}: {
    spec: Extract<
        FieldSpec,
        {
            kind: 'lines'
        }
    >
    path: string
    textKey: string
    value: unknown[]
}) {
    const { dispatch, issues } = useForm()
    const text = useFieldText()
    const t = useTranslations('profile.controls')
    const label = text.label(key)
    const add = () => {
        dispatch({
            type: 'list',
            path,
            value: [
                ...value,
                '',
            ],
        })
        setTimeout(() => document.getElementById(fieldId(joinPath(path, value.length)))?.focus(), 0)
    }
    return (
        <section
            aria-label={label}
            className="grid min-w-0 gap-3 border-t border-line pt-4 md:col-span-6"
        >
            <ListHead
                path={path}
                textKey={key}
                count={value.length}
                max={spec.max}
                onAdd={add}
            />
            {value.length > 0 && (
                <ol className="grid gap-2">
                    {value.map((line, index) => {
                        const linePath = joinPath(path, index)
                        const id = fieldId(linePath)
                        const errors = messagesAt(issues, linePath)
                        const name = t('line', {
                            label,
                            number: index + 1,
                        })
                        return (
                            <li
                                // biome-ignore lint/suspicious/noArrayIndexKey: plain strings, the position is their identity
                                key={index}
                                className="grid gap-1.5"
                            >
                                <div className="flex items-start gap-2">
                                    <span
                                        aria-hidden="true"
                                        className="label w-6 pt-3 text-right text-muted-foreground"
                                    >
                                        {index + 1}
                                    </span>
                                    <Textarea
                                        id={id}
                                        value={asText(line)}
                                        rows={2}
                                        maxLength={spec.maxLength}
                                        aria-label={name}
                                        aria-invalid={errors.length > 0 || undefined}
                                        aria-describedby={errors.length > 0 ? `${id}-error` : undefined}
                                        onChange={event =>
                                            dispatch({
                                                type: 'set',
                                                path: linePath,
                                                value: event.target.value,
                                            })
                                        }
                                        className="min-h-11 px-3.5 leading-relaxed"
                                    />
                                    <ItemControls
                                        listPath={path}
                                        items={value}
                                        index={index}
                                        name={name}
                                    />
                                </div>
                                {errors.length > 0 && (
                                    <p
                                        id={`${id}-error`}
                                        role="alert"
                                        className="pl-8 text-xs text-destructive"
                                    >
                                        {errors.join(' · ')}
                                    </p>
                                )}
                            </li>
                        )
                    })}
                </ol>
            )}
        </section>
    )
}
