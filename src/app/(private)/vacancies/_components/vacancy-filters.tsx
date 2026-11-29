'use client'

import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { type VacancyFacets } from '@/lib/api/types'
import { type VacancyFilters } from '@/lib/api/vacancies'
import { cn } from '@/lib/utils'
import { activeCount, type FilterKey, type ListKey, listOf, set, toggle } from '@/lib/vacancies/filters'

const selectClass =
    'w-full [&_select]:h-11 [&_select]:truncate [&_select]:pr-9 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm'

/** "General · 3": an option with the count the facets give it, the bare label while they load. */
const counted = (label: string, values: VacancyFacets['kind'] | undefined, value: string) => {
    const count = values?.find(item => item.value === value)?.count
    return count === undefined ? label : `${label} · ${count}`
}

/** Locations offered under the field, the most frequent first. */
const LOCATIONS_SHOWN = 6

/** Facet values shown before "Show all". */
const SHORT_LIST = 10

/**
 * A facet as toggle buttons with counts (the kit's filter look): any of the pressed roles,
 * technologies and remote modes; all of the pressed tags.
 */
function Facet({
    name,
    filterKey,
    values,
    filters,
    onChange,
    label,
}: {
    name: string
    filterKey: ListKey
    values: VacancyFacets['roles']
    filters: VacancyFilters
    onChange: (next: VacancyFilters) => void
    label?: (value: string) => string
}) {
    const t = useTranslations('vacancies.filters')
    const [all, setAll] = useState(false)
    const chosen = listOf(filters[filterKey])
    // A chosen value stays visible even when the facets of the open vacancies do not list it.
    const known = values.map(item => item.value)
    const entries = [
        ...values,
        ...chosen
            .filter(value => !known.includes(value))
            .map(value => ({
                value,
                count: 0,
            })),
    ]
    const shown = all ? entries : entries.filter((item, index) => index < SHORT_LIST || chosen.includes(item.value))
    if (entries.length === 0) return null
    return (
        <fieldset className="grid min-w-0 grid-cols-1 gap-2">
            <legend className="label mb-2 text-muted-foreground">{name}</legend>
            <div className="flex flex-wrap gap-1.5">
                {shown.map(item => (
                    <button
                        key={item.value}
                        type="button"
                        aria-pressed={chosen.includes(item.value)}
                        onClick={() => onChange(toggle(filters, filterKey, item.value))}
                        className="inline-flex min-h-9 items-center gap-2 border border-line px-2.5 text-xs text-soft outline-none hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background pointer-coarse:min-h-11"
                    >
                        <span translate={filterKey === 'primaryTech' || filterKey === 'tags' ? 'no' : undefined}>
                            {label ? label(item.value) : item.value}
                        </span>
                        <span className="tabular-nums opacity-70">{item.count}</span>
                    </button>
                ))}
            </div>
            {entries.length > SHORT_LIST && (
                <button
                    type="button"
                    aria-expanded={all}
                    onClick={() => setAll(value => !value)}
                    className="justify-self-start text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                    {all
                        ? t('fewer')
                        : t('more', {
                              count: entries.length - shown.length,
                          })}
                </button>
            )}
        </fieldset>
    )
}

/**
 * The filters of the base. Text fields apply after a pause in typing; everything else at
 * once. Each facet counts what the other filters select (the API's facets take the filters).
 */
export function VacancyFiltersPanel({
    filters,
    facets,
    onChange,
    onReset,
    className,
}: {
    filters: VacancyFilters
    facets: VacancyFacets | undefined
    onChange: (next: VacancyFilters) => void
    onReset: () => void
    className?: string
}) {
    const t = useTranslations('vacancies')
    const id = useId()
    const [location, setLocation] = useState(filters.location ?? '')
    const update = (key: FilterKey, value: string | undefined) => onChange(set(filters, key, value))
    return (
        <div className={cn('grid grid-cols-1 content-start gap-6', className)}>
            <div className="grid grid-cols-1 gap-2">
                <label
                    htmlFor={`${id}-state`}
                    className="label text-muted-foreground"
                >
                    {t('filters.state')}
                </label>
                <NativeSelect
                    id={`${id}-state`}
                    value={filters.state ?? 'open'}
                    onChange={event => update('state', event.target.value)}
                    className={selectClass}
                >
                    {[
                        'open',
                        'closed',
                        'all',
                    ].map(value => (
                        <NativeSelectOption
                            key={value}
                            value={value}
                        >
                            {t(`filters.states.${value as 'open'}`)}
                        </NativeSelectOption>
                    ))}
                </NativeSelect>
            </div>
            <Facet
                name={t('filters.role')}
                filterKey="role"
                values={facets?.roles ?? []}
                filters={filters}
                onChange={onChange}
                label={value => (t.has(`roles.${value}` as never) ? t(`roles.${value}` as never) : value)}
            />
            <Facet
                name={t('filters.remote')}
                filterKey="remote"
                values={facets?.remote ?? []}
                filters={filters}
                onChange={onChange}
                label={value => (t.has(`remote.${value}` as never) ? t(`remote.${value}` as never) : value)}
            />
            <Facet
                name={t('filters.primaryTech')}
                filterKey="primaryTech"
                values={facets?.primaryTech ?? []}
                filters={filters}
                onChange={onChange}
            />
            <Facet
                name={t('filters.tags')}
                filterKey="tags"
                values={facets?.tags ?? []}
                filters={filters}
                onChange={onChange}
            />
            <div className="grid grid-cols-1 gap-2">
                <label
                    htmlFor={`${id}-location`}
                    className="label text-muted-foreground"
                >
                    {t('filters.location')}
                </label>
                <Input
                    id={`${id}-location`}
                    name="location"
                    value={location}
                    placeholder={t('filters.locationPlaceholder')}
                    autoComplete="off"
                    maxLength={100}
                    onChange={event => setLocation(event.target.value)}
                    onBlur={() => update('location', location.trim() || undefined)}
                    onKeyDown={event => {
                        if (event.key === 'Enter') {
                            event.preventDefault()
                            update('location', location.trim() || undefined)
                        }
                    }}
                />
                {(facets?.location.length ?? 0) > 0 && (
                    <fieldset
                        aria-label={t('filters.locations')}
                        className="flex min-w-0 flex-wrap gap-1.5"
                    >
                        {facets?.location.slice(0, LOCATIONS_SHOWN).map(item => {
                            const pressed = filters.location === item.value
                            return (
                                <button
                                    key={item.value}
                                    type="button"
                                    aria-pressed={pressed}
                                    onClick={() => {
                                        setLocation(pressed ? '' : item.value)
                                        update('location', pressed ? undefined : item.value)
                                    }}
                                    className="inline-flex min-h-9 max-w-full items-center gap-2 border border-line px-2.5 text-xs text-soft outline-none hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background pointer-coarse:min-h-11"
                                >
                                    <span className="truncate">{item.value}</span>
                                    <span className="tabular-nums opacity-70">{item.count}</span>
                                </button>
                            )
                        })}
                    </fieldset>
                )}
            </div>
            <div className="grid grid-cols-1 gap-2">
                <label
                    htmlFor={`${id}-kind`}
                    className="label text-muted-foreground"
                >
                    {t('filters.kind')}
                </label>
                <NativeSelect
                    id={`${id}-kind`}
                    value={filters.kind ?? ''}
                    onChange={event => update('kind', event.target.value || undefined)}
                    className={selectClass}
                >
                    <NativeSelectOption value="">{t('filters.any')}</NativeSelectOption>
                    <NativeSelectOption value="specific">
                        {counted(t('kinds.specific'), facets?.kind, 'specific')}
                    </NativeSelectOption>
                    <NativeSelectOption value="general">
                        {counted(t('kinds.general'), facets?.kind, 'general')}
                    </NativeSelectOption>
                </NativeSelect>
            </div>
            <div className="grid grid-cols-1 gap-2">
                <label
                    htmlFor={`${id}-ai`}
                    className="label text-muted-foreground"
                >
                    {t('filters.aiRequirements')}
                </label>
                <NativeSelect
                    id={`${id}-ai`}
                    value={filters.aiRequirements ?? ''}
                    onChange={event => update('aiRequirements', event.target.value || undefined)}
                    className={selectClass}
                >
                    <NativeSelectOption value="">{t('filters.any')}</NativeSelectOption>
                    <NativeSelectOption value="true">
                        {counted(t('filters.aiYes'), facets?.aiRequirements, 'true')}
                    </NativeSelectOption>
                    <NativeSelectOption value="false">
                        {counted(t('filters.aiNo'), facets?.aiRequirements, 'false')}
                    </NativeSelectOption>
                </NativeSelect>
            </div>
            <div className="grid grid-cols-1 gap-2">
                <label
                    htmlFor={`${id}-duplicates`}
                    className="label text-muted-foreground"
                >
                    {t('filters.duplicates')}
                </label>
                <NativeSelect
                    id={`${id}-duplicates`}
                    value={filters.duplicates ?? ''}
                    onChange={event => update('duplicates', event.target.value || undefined)}
                    className={selectClass}
                >
                    <NativeSelectOption value="">{t('filters.duplicatesShow')}</NativeSelectOption>
                    <NativeSelectOption value="false">{t('filters.duplicatesHide')}</NativeSelectOption>
                </NativeSelect>
            </div>
            {activeCount(filters) > 0 && (
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        setLocation('')
                        onReset()
                    }}
                    className="h-11"
                >
                    {t('filters.reset')}
                </Button>
            )}
        </div>
    )
}
