'use client'

import { Checkbox } from '@nick-lukashik/ui/checkbox'
import { Input } from '@nick-lukashik/ui/input'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { Switch } from '@nick-lukashik/ui/switch'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { useTranslations } from 'next-intl'
import { type ReactNode } from 'react'
import { type FieldSpec, textKey } from '@/lib/profile/form-spec'
import { messagesAt } from '@/lib/profile/issues'
import { asArray, asRecord, asText, getIn, joinPath } from '@/lib/profile/paths'
import { cn } from '@/lib/utils'
import { CaseRefs } from './case-refs'
import { fieldId } from './editor-state'
import { useDocument, useFieldText, useForm, useOptionText } from './form-context'
import { ItemList, LinesField } from './item-list'
import { TagInput } from './tag-input'

// Complete class names: Tailwind reads them as text.
const SPAN = {
    1: 'md:col-span-1',
    2: 'md:col-span-2',
    3: 'md:col-span-3',
    4: 'md:col-span-4',
    6: 'md:col-span-6',
} as const

export const FIELD_GRID = 'grid grid-cols-1 gap-x-4 gap-y-5 md:grid-cols-6'

const selectClass =
    'w-full [&_select]:h-11 [&_select]:truncate [&_select]:pr-9 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm'

type FieldProps = {
    spec: FieldSpec
    /** Path of the object that holds this field. */
    base: string
    /** Key of that object in the catalogs. */
    textBase: string
    value: unknown
    /** A row of a list after the first: its labels repeat the first row's, so they are for screen readers only. */
    quiet?: boolean
    /** A row of a list: every control under its label, so the columns line up. */
    row?: boolean
}

/** The fields of one object, laid out on the six-column grid. */
export function Fields({
    specs,
    base,
    textBase,
    value,
    quiet,
    row,
    className,
}: {
    specs: FieldSpec[]
    base: string
    textBase: string
    value: unknown
    quiet?: boolean
    row?: boolean
    className?: string
}) {
    const record = asRecord(value)
    return (
        <div className={cn(FIELD_GRID, className)}>
            {specs.map(spec => (
                <Field
                    key={spec.key}
                    spec={spec}
                    base={base}
                    textBase={textBase}
                    value={spec.key === '' ? value : record[spec.key]}
                    quiet={quiet}
                    row={row}
                />
            ))}
        </div>
    )
}

/** Label, hint and the backend's messages around a control. */
function Shell({
    id,
    path,
    label,
    help,
    width = 6,
    quiet,
    inline,
    labelFor = true,
    children,
}: {
    id: string
    path: string
    label: string
    help?: string
    width?: 1 | 2 | 3 | 4 | 6
    quiet?: boolean
    /** A switch: the label sits next to it. */
    inline?: boolean
    /** False when the control is a group of its own (it names itself). */
    labelFor?: boolean
    children: (aria: { invalid: boolean; describedBy: string | undefined }) => ReactNode
}) {
    const { issues } = useForm()
    const errors = messagesAt(issues, path)
    const invalid = errors.length > 0
    const describedBy =
        [
            help ? `${id}-help` : null,
            invalid ? `${id}-error` : null,
        ]
            .filter(Boolean)
            .join(' ') || undefined
    const Label = labelFor ? 'label' : 'span'
    const labelNode = (
        <Label
            {...(labelFor
                ? {
                      htmlFor: id,
                  }
                : {
                      id: `${id}-label`,
                  })}
            className={cn('label text-muted-foreground', invalid && 'text-destructive', quiet && 'md:sr-only')}
        >
            {label}
        </Label>
    )
    return (
        <div
            data-slot="profile-field"
            data-invalid={invalid || undefined}
            className={cn('flex min-w-0 flex-col gap-2', SPAN[width])}
        >
            {inline ? (
                <div className={cn('flex min-h-11 items-center gap-3', quiet && 'md:min-h-11')}>
                    {children({
                        invalid,
                        describedBy,
                    })}
                    {labelNode}
                </div>
            ) : (
                <>
                    {labelNode}
                    {children({
                        invalid,
                        describedBy,
                    })}
                </>
            )}
            {help && (
                <p
                    id={`${id}-help`}
                    className={cn('text-xs leading-normal text-muted-foreground', quiet && 'sr-only')}
                >
                    {help}
                </p>
            )}
            {invalid && (
                <p
                    id={`${id}-error`}
                    role="alert"
                    className="text-xs leading-normal text-destructive"
                >
                    {errors.join(' · ')}
                </p>
            )}
        </div>
    )
}

function Field({ spec, base, textBase, value, quiet, row }: FieldProps) {
    const { dispatch, readOnly } = useForm()
    const text = useFieldText()
    const optionText = useOptionText()
    const t = useTranslations('profile.controls')
    const path = spec.key === '' ? base : joinPath(base, spec.key)
    const key = textKey(textBase, spec.key)
    const id = fieldId(path)
    const label = text.label(key)
    const help = text.help(key)
    const set = (next: unknown) =>
        dispatch({
            type: 'set',
            path,
            value: next,
        })
    const shell = {
        id,
        path,
        label,
        help,
        width: spec.width,
        quiet,
    }

    switch (spec.kind) {
        case 'text':
            return (
                <Shell {...shell}>
                    {aria => (
                        <Input
                            id={id}
                            name={path}
                            type={spec.input ?? 'text'}
                            inputMode={spec.input}
                            value={asText(value)}
                            maxLength={spec.maxLength}
                            placeholder={spec.placeholder}
                            autoComplete="off"
                            spellCheck={spec.code || spec.input ? false : undefined}
                            translate={spec.code ? 'no' : undefined}
                            onBlur={event => {
                                // Spaces at the ends are never meant, and the backend would refuse some of them.
                                const trimmed = event.target.value.trim()
                                if (trimmed !== event.target.value)
                                    set(spec.optional && trimmed === '' ? undefined : trimmed)
                            }}
                            aria-invalid={aria.invalid || undefined}
                            aria-describedby={aria.describedBy}
                            onChange={event =>
                                set(spec.optional && event.target.value === '' ? undefined : event.target.value)
                            }
                        />
                    )}
                </Shell>
            )
        case 'area':
            return (
                <Shell {...shell}>
                    {aria => (
                        <Textarea
                            id={id}
                            name={path}
                            value={asText(value)}
                            rows={spec.rows ?? 3}
                            maxLength={spec.maxLength}
                            aria-invalid={aria.invalid || undefined}
                            aria-describedby={aria.describedBy}
                            onChange={event => set(event.target.value)}
                            className="px-3.5 leading-relaxed"
                        />
                    )}
                </Shell>
            )
        case 'number':
            return (
                <Shell {...shell}>
                    {aria => (
                        <Input
                            id={id}
                            name={path}
                            type="number"
                            inputMode="numeric"
                            min={spec.min}
                            max={spec.max}
                            step={1}
                            value={typeof value === 'number' ? value : ''}
                            aria-invalid={aria.invalid || undefined}
                            aria-describedby={aria.describedBy}
                            onChange={event => {
                                const raw = event.target.value
                                // An emptied required number is sent as null: the backend names the field.
                                if (raw === '') set(spec.optional ? undefined : null)
                                else if (Number.isFinite(Number(raw))) set(Number(raw))
                            }}
                        />
                    )}
                </Shell>
            )
        case 'month':
        case 'date':
            return (
                <Shell {...shell}>
                    {aria => (
                        <Input
                            id={id}
                            name={path}
                            type={spec.kind}
                            value={asText(value)}
                            aria-invalid={aria.invalid || undefined}
                            aria-describedby={aria.describedBy}
                            onChange={event => {
                                const raw = event.target.value
                                if (raw !== '') set(raw)
                                else if (spec.kind === 'date' || spec.empty === 'unset') set(undefined)
                                else set(spec.empty === 'null' ? null : '')
                            }}
                        />
                    )}
                </Shell>
            )
        case 'select': {
            const current = asText(value)
            const known = spec.options.includes(current)
            return (
                <Shell {...shell}>
                    {aria => (
                        <NativeSelect
                            id={id}
                            value={current}
                            aria-invalid={aria.invalid || undefined}
                            aria-describedby={aria.describedBy}
                            onChange={event => set(event.target.value === '' ? undefined : event.target.value)}
                            className={selectClass}
                        >
                            {(spec.optional || current === '') && (
                                <NativeSelectOption value="">{t('notSet')}</NativeSelectOption>
                            )}
                            {!known && current !== '' && (
                                <NativeSelectOption value={current}>{current}</NativeSelectOption>
                            )}
                            {spec.options.map(option => (
                                <NativeSelectOption
                                    key={option}
                                    value={option}
                                >
                                    {optionText(spec.optionSet, option)}
                                </NativeSelectOption>
                            ))}
                        </NativeSelect>
                    )}
                </Shell>
            )
        }
        case 'tristate':
            return (
                <Shell {...shell}>
                    {aria => (
                        <NativeSelect
                            id={id}
                            value={value === true ? 'yes' : value === false ? 'no' : ''}
                            aria-invalid={aria.invalid || undefined}
                            aria-describedby={aria.describedBy}
                            onChange={event =>
                                set(event.target.value === '' ? undefined : event.target.value === 'yes')
                            }
                            className={selectClass}
                        >
                            <NativeSelectOption value="">{t('notSet')}</NativeSelectOption>
                            <NativeSelectOption value="yes">{t('yes')}</NativeSelectOption>
                            <NativeSelectOption value="no">{t('no')}</NativeSelectOption>
                        </NativeSelect>
                    )}
                </Shell>
            )
        case 'switch':
            return (
                <Shell
                    {...shell}
                    inline={!row}
                >
                    {aria => (
                        <span className={cn(row && 'flex min-h-11 items-center')}>
                            <Switch
                                id={id}
                                checked={value === true}
                                disabled={readOnly}
                                aria-invalid={aria.invalid || undefined}
                                aria-describedby={aria.describedBy}
                                onCheckedChange={set}
                            />
                        </span>
                    )}
                </Shell>
            )
        case 'tags':
            return (
                <Shell {...shell}>
                    {aria => (
                        <TagInput
                            id={id}
                            label={label}
                            value={asArray(value).filter(item => typeof item === 'string')}
                            max={spec.max}
                            maxLength={spec.maxLength}
                            disabled={readOnly}
                            invalid={aria.invalid}
                            describedBy={aria.describedBy}
                            onChange={set}
                        />
                    )}
                </Shell>
            )
        case 'checks': {
            const chosen = asArray(value)
            return (
                <Shell
                    {...shell}
                    labelFor={false}
                >
                    {aria => (
                        <fieldset
                            id={id}
                            tabIndex={-1}
                            aria-labelledby={`${id}-label`}
                            aria-describedby={aria.describedBy}
                            className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-6 gap-y-2"
                        >
                            {spec.options.map(option => (
                                <label
                                    key={option}
                                    htmlFor={`${id}-${option}`}
                                    className="flex items-center gap-2.5 text-sm"
                                >
                                    <Checkbox
                                        id={`${id}-${option}`}
                                        checked={chosen.includes(option)}
                                        disabled={readOnly}
                                        onCheckedChange={checked =>
                                            // Kept in the order of the closed list, whatever was ticked first.
                                            set(
                                                spec.options.filter(item =>
                                                    item === option ? checked === true : chosen.includes(item),
                                                ),
                                            )
                                        }
                                    />
                                    {optionText(spec.optionSet, option)}
                                </label>
                            ))}
                        </fieldset>
                    )}
                </Shell>
            )
        }
        case 'ratings': {
            const ratings = asRecord(value)
            return (
                <Shell
                    {...shell}
                    labelFor={false}
                >
                    {aria => (
                        <fieldset
                            id={id}
                            tabIndex={-1}
                            aria-labelledby={`${id}-label`}
                            aria-describedby={aria.describedBy}
                            className="grid min-w-0 grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-3"
                        >
                            {spec.categories.map(category => (
                                <RatingCell
                                    key={category}
                                    path={joinPath(path, category)}
                                    category={category}
                                    value={ratings[category]}
                                />
                            ))}
                        </fieldset>
                    )}
                </Shell>
            )
        }
        case 'fixed':
            return (
                <Shell
                    {...shell}
                    labelFor={false}
                >
                    {() => (
                        <p
                            id={id}
                            tabIndex={-1}
                            className="flex min-h-11 items-center border border-line px-3.5 text-sm text-soft"
                        >
                            {asText(value)}
                        </p>
                    )}
                </Shell>
            )
        case 'employmentRef':
            return (
                <Shell {...shell}>
                    {aria => (
                        <EmploymentSelect
                            id={id}
                            value={asText(value)}
                            invalid={aria.invalid}
                            describedBy={aria.describedBy}
                            onChange={next => {
                                set(next)
                                // A project belongs to one employment: it does not move with the case. The cases
                                // of an employment of the base CV are that employment's: they go with it.
                                dispatch(
                                    base.startsWith('baseCv.')
                                        ? {
                                              type: 'set',
                                              path: joinPath(base, 'caseIds'),
                                              value: [],
                                          }
                                        : {
                                              type: 'set',
                                              path: joinPath(base, 'projectId'),
                                              value: null,
                                          },
                                )
                            }}
                        />
                    )}
                </Shell>
            )
        case 'caseRefs':
            return (
                <CaseRefs
                    path={path}
                    textKey={key}
                    value={value}
                    max={spec.max}
                    width={spec.width}
                />
            )
        case 'projectRef':
            return (
                <Shell {...shell}>
                    {aria => (
                        <ProjectSelect
                            id={id}
                            casePath={base}
                            value={typeof value === 'string' ? value : ''}
                            invalid={aria.invalid}
                            describedBy={aria.describedBy}
                            onChange={next => set(next === '' ? null : next)}
                        />
                    )}
                </Shell>
            )
        case 'lines':
            return (
                <LinesField
                    spec={spec}
                    path={path}
                    textKey={key}
                    value={asArray(value)}
                />
            )
        case 'group':
            if (spec.kept) return null
            return (
                <Group
                    spec={spec}
                    path={path}
                    textKey={key}
                    value={value}
                />
            )
        case 'list':
            return (
                <ItemList
                    spec={spec}
                    path={path}
                    textKey={key}
                    value={asArray(value)}
                />
            )
    }
}

function RatingCell({ path, category, value }: { path: string; category: string; value: unknown }) {
    const { dispatch, issues } = useForm()
    const t = useTranslations('profile')
    const id = fieldId(path)
    const invalid = messagesAt(issues, path).length > 0
    const rating = typeof value === 'number' ? value : 0
    const name = t.has(`categories.${category}` as never) ? t(`categories.${category}` as never) : category
    return (
        <label
            htmlFor={id}
            className={cn(
                'flex min-h-11 items-center gap-2.5 bg-background py-1 pr-1 pl-3',
                rating === 0 && 'text-muted-foreground',
            )}
        >
            <span
                translate="no"
                className="label w-6 shrink-0"
            >
                {category}
            </span>
            <span className="min-w-0 flex-1 text-xs leading-tight">{name}</span>
            <input
                id={id}
                name={path}
                type="number"
                inputMode="numeric"
                min={0}
                max={5}
                step={1}
                value={typeof value === 'number' ? value : ''}
                aria-invalid={invalid || undefined}
                onChange={event =>
                    dispatch({
                        type: 'set',
                        path,
                        value: event.target.value === '' ? null : Number(event.target.value),
                    })
                }
                className={cn(
                    'h-9 w-12 shrink-0 border border-line bg-transparent text-center text-base font-bold text-foreground outline-none hover:border-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring aria-invalid:border-destructive md:text-sm pointer-coarse:h-11',
                    rating === 0 && 'font-normal text-muted-foreground',
                )}
            />
        </label>
    )
}

/** An employment's company and title, as a case's select names it. */
export function employmentName(employment: unknown): string {
    const record = asRecord(employment)
    const company = asText(asRecord(record.company).name)
    return company || asText(record.title) || asText(record.id)
}

function EmploymentSelect({
    id,
    value,
    invalid,
    describedBy,
    onChange,
}: {
    id: string
    value: string
    invalid: boolean
    describedBy?: string
    onChange: (next: string) => void
}) {
    const document = useDocument()
    const t = useTranslations('profile')
    const employments = asArray(document.employments).map(asRecord)
    const known = employments.some(employment => employment.id === value)
    return (
        <NativeSelect
            id={id}
            value={value}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={event => onChange(event.target.value)}
            className={selectClass}
        >
            {!known && (
                <NativeSelectOption value={value}>
                    {value === ''
                        ? t('cases.noEmployment')
                        : t('cases.orphans', {
                              id: value,
                          })}
                </NativeSelectOption>
            )}
            {employments.map((employment, index) => (
                <NativeSelectOption
                    // biome-ignore lint/suspicious/noArrayIndexKey: ids may repeat while they are typed
                    key={index}
                    value={asText(employment.id)}
                >
                    {employmentName(employment)}
                </NativeSelectOption>
            ))}
        </NativeSelect>
    )
}

function ProjectSelect({
    id,
    casePath,
    value,
    invalid,
    describedBy,
    onChange,
}: {
    id: string
    casePath: string
    value: string
    invalid: boolean
    describedBy?: string
    onChange: (next: string) => void
}) {
    const document = useDocument()
    const t = useTranslations('profile.controls')
    const employmentId = asRecord(getIn(document, casePath)).employmentId
    const employment = asArray(document.employments)
        .map(asRecord)
        .find(item => item.id === employmentId)
    const projects = asArray(employment?.projects).map(asRecord)
    const known = value === '' || projects.some(project => project.id === value)
    return (
        <NativeSelect
            id={id}
            value={value}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={event => onChange(event.target.value)}
            className={selectClass}
        >
            <NativeSelectOption value="">{t('none')}</NativeSelectOption>
            {!known && <NativeSelectOption value={value}>{value}</NativeSelectOption>}
            {projects.map((project, index) => (
                <NativeSelectOption
                    // biome-ignore lint/suspicious/noArrayIndexKey: ids may repeat while they are typed
                    key={index}
                    value={asText(project.id)}
                >
                    {asText(project.name) || asText(project.id)}
                </NativeSelectOption>
            ))}
        </NativeSelect>
    )
}

/** A nested object: its fields under one heading. An optional one has a switch that adds and removes it. */
function Group({
    spec,
    path,
    textKey: key,
    value,
}: {
    spec: Extract<
        FieldSpec,
        {
            kind: 'group'
        }
    >
    path: string
    textKey: string
    value: unknown
}) {
    const { dispatch, issues, readOnly } = useForm()
    const text = useFieldText()
    const t = useTranslations('profile.controls')
    const id = fieldId(path)
    const help = text.help(key)
    const errors = messagesAt(issues, path)
    const present = value !== undefined && value !== null
    const { blank } = spec
    return (
        <fieldset
            id={blank ? undefined : id}
            tabIndex={blank ? undefined : -1}
            className={cn('min-w-0 border-t border-line pt-4', SPAN[spec.width ?? 6])}
        >
            <legend className="float-left mb-4 flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <span className="text-sm font-bold">{text.label(key)}</span>
                {blank && (
                    <span className="flex items-center gap-2.5">
                        <Switch
                            id={id}
                            checked={present}
                            disabled={readOnly}
                            aria-label={`${text.label(key)}: ${t('specified')}`}
                            onCheckedChange={checked =>
                                dispatch({
                                    type: 'set',
                                    path,
                                    value: checked ? blank() : undefined,
                                })
                            }
                        />
                        <span
                            aria-hidden="true"
                            className="label text-muted-foreground"
                        >
                            {t('specified')}
                        </span>
                    </span>
                )}
            </legend>
            <div className="clear-both grid gap-4">
                {help && <p className="-mt-2 text-xs leading-normal text-muted-foreground">{help}</p>}
                {errors.length > 0 && (
                    <p
                        role="alert"
                        className="text-xs text-destructive"
                    >
                        {errors.join(' · ')}
                    </p>
                )}
                {(!blank || present) && (
                    <Fields
                        specs={spec.fields}
                        base={path}
                        textBase={key}
                        value={value}
                    />
                )}
            </div>
        </fieldset>
    )
}
