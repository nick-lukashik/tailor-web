'use client'

import { Button } from '@nick-lukashik/ui/button'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { messagesAt } from '@/lib/profile/issues'
import { asArray, asRecord, asText, getIn, joinPath } from '@/lib/profile/paths'
import { cn } from '@/lib/utils'
import { fieldId } from './editor-state'
import { useDocument, useFieldText, useForm } from './form-context'

const iconButton =
    'size-9 shrink-0 text-muted-foreground hover:text-foreground disabled:opacity-40 pointer-coarse:size-11'
const selectClass =
    'w-full [&_select]:h-11 [&_select]:truncate [&_select]:pr-9 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm'

/**
 * The cases of one employment of the base CV, in bullet order (D-162): moved up and down,
 * taken out, and added from the profile's cases of that employment (`employmentId` beside it).
 * Built here from the kit's tokens: the kit has no ordered picker.
 */
export function CaseRefs({
    path,
    textKey,
    value,
    max,
    width,
}: {
    path: string
    textKey: string
    value: unknown
    max: number
    width?: number
}) {
    const document = useDocument()
    const { dispatch, issues, readOnly } = useForm()
    const text = useFieldText()
    const t = useTranslations('profile.caseRefs')
    const controls = useTranslations('profile.controls')
    const [adding, setAdding] = useState('')
    const id = fieldId(path)
    const chosen = asArray(value).map(asText)
    const parent = path.split('.').slice(0, -1).join('.')
    const employmentId = asText(getIn(document, joinPath(parent, 'employmentId')))
    const cases = asArray(document.cases).map(asRecord)
    const titleOf = (caseId: string) => asText(cases.find(item => item.id === caseId)?.title)
    const offered = cases.filter(item => item.employmentId === employmentId && !chosen.includes(asText(item.id)))
    const errors = messagesAt(issues, path)
    const set = (next: string[]) =>
        dispatch({
            type: 'set',
            path,
            value: next,
        })
    const move = (from: number, to: number) => {
        const next = [
            ...chosen,
        ]
        const [item] = next.splice(from, 1)
        next.splice(to, 0, item as string)
        set(next)
    }
    const label = text.label(textKey)
    return (
        <fieldset
            id={id}
            tabIndex={-1}
            aria-describedby={errors.length > 0 ? `${id}-error` : undefined}
            className={cn('grid min-w-0 gap-2', width === 6 || width === undefined ? 'md:col-span-6' : 'md:col-span-4')}
        >
            <legend className="label mb-2 text-muted-foreground">
                {label}{' '}
                <span className="tabular-nums">
                    {controls('limit', {
                        count: chosen.length,
                        max,
                    })}
                </span>
            </legend>
            {employmentId === '' ? (
                <p className="text-xs text-muted-foreground">{t('pickEmployment')}</p>
            ) : chosen.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t('none')}</p>
            ) : (
                <ol className="grid border border-line">
                    {chosen.map((caseId, index) => {
                        const title = titleOf(caseId)
                        const name = title || caseId
                        const itemErrors = messagesAt(issues, joinPath(path, index))
                        return (
                            <li
                                key={caseId}
                                className="flex items-center gap-2 border-t border-line py-1 pr-1 pl-3 first:border-t-0"
                            >
                                <span
                                    aria-hidden="true"
                                    className="label w-6 shrink-0 text-muted-foreground tabular-nums"
                                >
                                    {index + 1}
                                </span>
                                <span className="grid min-w-0 flex-1 gap-0.5 py-1.5">
                                    <span className={cn('text-sm', !title && 'text-muted-foreground')}>
                                        {title
                                            || t('unknown', {
                                                id: caseId,
                                            })}
                                    </span>
                                    {itemErrors.length > 0 && (
                                        <span
                                            role="alert"
                                            className="text-xs text-destructive"
                                        >
                                            {itemErrors.join(' · ')}
                                        </span>
                                    )}
                                </span>
                                {!readOnly && (
                                    <>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={index === 0}
                                            aria-label={controls('moveUpItem', {
                                                name,
                                            })}
                                            onClick={() => move(index, index - 1)}
                                            className={iconButton}
                                        >
                                            <ArrowUpIcon aria-hidden="true" />
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={index === chosen.length - 1}
                                            aria-label={controls('moveDownItem', {
                                                name,
                                            })}
                                            onClick={() => move(index, index + 1)}
                                            className={iconButton}
                                        >
                                            <ArrowDownIcon aria-hidden="true" />
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label={controls('removeItem', {
                                                name,
                                            })}
                                            onClick={() => set(chosen.filter((_, at) => at !== index))}
                                            className={iconButton}
                                        >
                                            <XIcon aria-hidden="true" />
                                        </Button>
                                    </>
                                )}
                            </li>
                        )
                    })}
                </ol>
            )}
            {!readOnly && employmentId !== '' && offered.length > 0 && chosen.length < max && (
                <div className="flex flex-wrap items-end gap-2">
                    <div className="grid min-w-0 flex-1 gap-1.5">
                        <label
                            htmlFor={`${id}-add`}
                            className="text-xs text-muted-foreground"
                        >
                            {t('add')}
                        </label>
                        <NativeSelect
                            id={`${id}-add`}
                            value={adding}
                            onChange={event => setAdding(event.target.value)}
                            className={selectClass}
                        >
                            <NativeSelectOption value="">{t('choose')}</NativeSelectOption>
                            {offered.map(item => (
                                <NativeSelectOption
                                    key={asText(item.id)}
                                    value={asText(item.id)}
                                >
                                    {asText(item.title) || asText(item.id)}
                                </NativeSelectOption>
                            ))}
                        </NativeSelect>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={adding === ''}
                        onClick={() => {
                            set([
                                ...chosen,
                                adding,
                            ])
                            setAdding('')
                        }}
                        className="h-11"
                    >
                        <PlusIcon aria-hidden="true" />
                        {controls('add')}
                    </Button>
                </div>
            )}
            {errors.length > 0 && (
                <p
                    id={`${id}-error`}
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {errors.join(' · ')}
                </p>
            )}
        </fieldset>
    )
}
