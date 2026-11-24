'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { PlusIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { CASE_CATEGORIES } from '@/lib/profile/document'
import { type FieldSpec, SECTION_FIELDS } from '@/lib/profile/form-spec'
import { messagesAt } from '@/lib/profile/issues'
import { asArray, asRecord, asText, joinPath, swap } from '@/lib/profile/paths'
import { fieldId } from './editor-state'
import { employmentName, Fields } from './fields'
import { useDocument, useForm } from './form-context'
import { usePeriod } from './item-badges'
import { ItemCard, ItemControls } from './item-list'

const PATH = 'cases'
const caseSpec = SECTION_FIELDS.cases[0] as Extract<
    FieldSpec,
    {
        kind: 'list'
    }
>
const MAX = caseSpec.max

type Entry = {
    item: Record<string, unknown>
    /** Position in the document's `cases`. */
    index: number
}

const selectClass =
    'w-full [&_select]:h-11 [&_select]:truncate [&_select]:pr-9 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm'

/** The strongest categories of a case, as `FE 5`. */
function topRatings(item: Record<string, unknown>) {
    const ratings = asRecord(item.categoryRatings)
    return CASE_CATEGORIES.map(category => ({
        category,
        rating: typeof ratings[category] === 'number' ? (ratings[category] as number) : 0,
    }))
        .filter(entry => entry.rating > 0)
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 3)
        .map(entry => ({
            category: entry.category,
            label: `${entry.category} ${entry.rating}`,
        }))
}

/**
 * The achievement bank. There are dozens of cases, so they are shown under the
 * employment each belongs to, closed, and can be narrowed by text, by a category
 * (cases rated above 0 in it, strongest first) and by a technology. The document
 * keeps one flat list; moving a case moves it among the cases of its employment.
 */
export function CasesSection({ value }: { value: unknown[] }) {
    const { dispatch, issues, readOnly } = useForm()
    const document = useDocument()
    const t = useTranslations('profile')
    const period = usePeriod()
    const filterId = useId()
    const [search, setSearch] = useState('')
    const [category, setCategory] = useState('')
    const [technology, setTechnology] = useState('')

    const entries: Entry[] = value.map((item, index) => ({
        item: asRecord(item),
        index,
    }))
    const employments = asArray(document.employments).map(asRecord)
    const technologies = [
        ...new Set(entries.flatMap(entry => asArray(entry.item.technologies).map(asText))),
    ].sort((a, b) => a.localeCompare(b))

    const needle = search.trim().toLowerCase()
    const matches = (entry: Entry) => {
        const { item } = entry
        if (category !== '' && !((asRecord(item.categoryRatings)[category] as number) > 0)) return false
        if (technology !== '' && !asArray(item.technologies).includes(technology)) return false
        if (needle === '') return true
        return [
            item.title,
            item.id,
            item.primaryTheme,
            ...asArray(item.technologies),
            ...asArray(item.secondaryThemes),
        ].some(text => asText(text).toLowerCase().includes(needle))
    }
    const filtered = needle !== '' || category !== '' || technology !== ''
    const shown = entries.filter(matches)
    const byRating = (list: Entry[]) =>
        category === ''
            ? list
            : [
                  ...list,
              ].sort(
                  (a, b) =>
                      (asRecord(b.item.categoryRatings)[category] as number)
                      - (asRecord(a.item.categoryRatings)[category] as number),
              )

    const known = new Set(employments.map(employment => employment.id))
    const orphanIds = [
        ...new Set(entries.filter(entry => !known.has(entry.item.employmentId)).map(entry => entry.item.employmentId)),
    ]

    const add = (employmentId: string) => {
        // After the last case of that employment, so it appears where it was added.
        const last = entries.findLast(entry => entry.item.employmentId === employmentId)?.index
        const at = last === undefined ? value.length : last + 1
        dispatch({
            type: 'list',
            path: PATH,
            value: [
                ...value.slice(0, at),
                {
                    ...caseSpec.blank(),
                    employmentId,
                },
                ...value.slice(at),
            ],
            map: index => (index >= at ? index + 1 : index),
            open: joinPath(PATH, at),
        })
        setTimeout(() => window.document.getElementById(fieldId(joinPath(joinPath(PATH, at), 'id')))?.focus(), 0)
    }

    const group = (key: string, id: unknown, heading: React.ReactNode, note: string, addName?: string) => {
        const all = entries.filter(entry => entry.item.employmentId === id)
        const visible = byRating(all.filter(matches))
        if (filtered && visible.length === 0) return null
        return (
            <section
                key={key}
                aria-label={addName ?? String(id)}
                className="grid gap-3"
            >
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                    <div className="grid gap-1">
                        <h3 className="display text-3xl">{heading}</h3>
                        <p className="label text-muted-foreground">
                            {[
                                note,
                                t('cases.groupCount', {
                                    count: all.length,
                                }),
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        </p>
                    </div>
                    {!readOnly && addName !== undefined && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={value.length >= MAX}
                            onClick={() => add(asText(id))}
                            aria-label={t('cases.addTo', {
                                name: addName,
                            })}
                        >
                            <PlusIcon aria-hidden="true" />
                            {t('fields.cases._add')}
                        </Button>
                    )}
                </div>
                {visible.length === 0 ? (
                    <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">
                        {t('controls.listEmpty')}
                    </p>
                ) : (
                    <ul className="border border-foreground">
                        {visible.map(entry => {
                            const { item, index } = entry
                            const place = all.indexOf(entry)
                            const neighbour = (direction: -1 | 1) => all[place + direction]
                            const path = joinPath(PATH, index)
                            const name =
                                asText(item.title)
                                || asText(item.id)
                                || t('controls.item', {
                                    number: index + 1,
                                })
                            return (
                                <ItemCard
                                    key={index}
                                    path={path}
                                    title={asText(item.title)}
                                    note={[
                                        asText(item.id),
                                        ...asArray(item.technologies).slice(0, 5).map(asText),
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    badges={
                                        <>
                                            {item.active === false && (
                                                <Badge variant="warn">{t('cases.inactive')}</Badge>
                                            )}
                                            {asArray(item.metricClaims).length > 0 && (
                                                <Badge variant="info">{t('cases.hasFigure')}</Badge>
                                            )}
                                            {topRatings(item).map(rating => (
                                                <Badge
                                                    key={rating.category}
                                                    variant="outline"
                                                    title={t(`categories.${rating.category}`)}
                                                >
                                                    {rating.label}
                                                </Badge>
                                            ))}
                                        </>
                                    }
                                    controls={
                                        <ItemControls
                                            listPath={PATH}
                                            items={value}
                                            index={index}
                                            name={name}
                                            canMoveUp={!filtered && place > 0}
                                            canMoveDown={!filtered && place < all.length - 1}
                                            onMove={direction => {
                                                const other = neighbour(direction)
                                                if (!other) return
                                                const next = [
                                                    ...value,
                                                ]
                                                next[index] = value[other.index]
                                                next[other.index] = value[index]
                                                dispatch({
                                                    type: 'list',
                                                    path: PATH,
                                                    value: next,
                                                    map: swap(index, other.index),
                                                })
                                                const moved = fieldId(joinPath(PATH, other.index))
                                                setTimeout(() => {
                                                    const first = window.document.getElementById(
                                                        `${moved}-${direction < 0 ? 'up' : 'down'}`,
                                                    )
                                                    const second = window.document.getElementById(
                                                        `${moved}-${direction < 0 ? 'down' : 'up'}`,
                                                    )
                                                    const target =
                                                        first instanceof HTMLButtonElement && !first.disabled
                                                            ? first
                                                            : second
                                                    target?.focus()
                                                }, 0)
                                            }}
                                        />
                                    }
                                >
                                    <Fields
                                        specs={caseSpec.fields}
                                        base={path}
                                        textBase="cases"
                                        value={item}
                                    />
                                </ItemCard>
                            )
                        })}
                    </ul>
                )}
            </section>
        )
    }

    const listErrors = messagesAt(issues, PATH)
    return (
        <div className="grid gap-8">
            <search className="grid gap-x-4 gap-y-3 border border-line p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)_auto] md:items-end">
                <div className="grid gap-2">
                    <label
                        htmlFor={`${filterId}-search`}
                        className="label text-muted-foreground"
                    >
                        {t('cases.search')}
                    </label>
                    <Input
                        id={`${filterId}-search`}
                        type="search"
                        value={search}
                        placeholder={t('cases.searchPlaceholder')}
                        onChange={event => setSearch(event.target.value)}
                    />
                </div>
                <div className="grid gap-2">
                    <label
                        htmlFor={`${filterId}-category`}
                        className="label text-muted-foreground"
                    >
                        {t('cases.category')}
                    </label>
                    <NativeSelect
                        id={`${filterId}-category`}
                        value={category}
                        onChange={event => setCategory(event.target.value)}
                        className={selectClass}
                    >
                        <NativeSelectOption value="">{t('cases.anyCategory')}</NativeSelectOption>
                        {CASE_CATEGORIES.map(item => (
                            <NativeSelectOption
                                key={item}
                                value={item}
                            >
                                {item} · {t(`categories.${item}`)}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                </div>
                <div className="grid gap-2">
                    <label
                        htmlFor={`${filterId}-technology`}
                        className="label text-muted-foreground"
                    >
                        {t('cases.technology')}
                    </label>
                    <NativeSelect
                        id={`${filterId}-technology`}
                        value={technology}
                        onChange={event => setTechnology(event.target.value)}
                        className={selectClass}
                    >
                        <NativeSelectOption value="">{t('cases.anyTechnology')}</NativeSelectOption>
                        {technologies.map(item => (
                            <NativeSelectOption
                                key={item}
                                value={item}
                            >
                                {item}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    disabled={!filtered}
                    onClick={() => {
                        setSearch('')
                        setCategory('')
                        setTechnology('')
                    }}
                    className="h-11"
                >
                    {t('cases.reset')}
                </Button>
                <p
                    aria-live="polite"
                    className="label text-muted-foreground md:col-span-4"
                >
                    {t('cases.shown', {
                        shown: shown.length,
                        total: entries.length,
                    })}
                </p>
            </search>
            {listErrors.length > 0 && (
                <p
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {listErrors.join(' ')}
                </p>
            )}
            {employments.length === 0 && orphanIds.length === 0 && (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">
                    {t('cases.noEmployments')}
                </p>
            )}
            {filtered && shown.length === 0 && (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">
                    {t('cases.nothingFound')}
                </p>
            )}
            {employments.map((employment, index) =>
                group(
                    `employment-${index}`,
                    employment.id,
                    employmentName(employment),
                    [
                        asText(employment.title),
                        period(employment),
                    ]
                        .filter(Boolean)
                        .join(' · '),
                    employmentName(employment),
                ),
            )}
            {orphanIds.map(id =>
                group(
                    `orphan-${String(id)}`,
                    id,
                    <span className="text-destructive">
                        {asText(id) === ''
                            ? t('cases.noEmployment')
                            : t('cases.orphans', {
                                  id: asText(id),
                              })}
                    </span>,
                    t('cases.orphansHint'),
                ),
            )}
        </div>
    )
}
