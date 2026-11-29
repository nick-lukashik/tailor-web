'use client'

import { Button } from '@nick-lukashik/ui/button'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { useQuery } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { browserApi } from '@/lib/api/browser'
import { poolQueries } from '@/lib/api/pool'
import { type Cv } from '@/lib/api/types'
import { diffLines, diffParts } from '@/lib/text/line-diff'
import { cn } from '@/lib/utils'
import { useProfileNames } from './profile-names'

/** Unchanged stretches longer than this are folded, a line of context kept on each side. */
const FOLD = 4

/** Toggle (the AI-only employment and the AI parts) in or out, and why. */
export function useToggleText() {
    const t = useTranslations('pool.cv')
    return (cv: Pick<Cv, 'withAiOnly'>) =>
        cv.withAiOnly === null ? t('toggle.unknown') : cv.withAiOnly ? t('toggle.yes') : t('toggle.no')
}

/**
 * Two ready versions side by side: line by line by their texts (what the employer reads), or by
 * their plans (what each was made from: versions, match, Toggle, the vacancy's skills, the cases).
 */
export function Compare({ applicationId, items }: { applicationId: string; items: Cv[] }) {
    const t = useTranslations('pool.cv.compare')
    const id = useId()
    const [left, setLeft] = useState(items[1]?.id ?? '')
    const [right, setRight] = useState(items[0]?.id ?? '')
    const [mode, setMode] = useState<'text' | 'plan'>('text')
    const a = items.find(item => item.id === left)
    const b = items.find(item => item.id === right)
    const pick = (value: string, onChange: (value: string) => void, label: string, which: string) => (
        <div className="grid gap-1.5">
            <label
                htmlFor={`${id}-${which}`}
                className="label text-muted-foreground"
            >
                {label}
            </label>
            <NativeSelect
                id={`${id}-${which}`}
                value={value}
                onChange={event => onChange(event.target.value)}
                className="w-40 [&_select]:h-11 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm"
            >
                {items.map(item => (
                    <NativeSelectOption
                        key={item.id}
                        value={item.id}
                    >
                        {t('option', {
                            version: item.version,
                        })}
                    </NativeSelectOption>
                ))}
            </NativeSelect>
        </div>
    )
    return (
        <details className="group border border-line">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span>{t('summary')}</span>
                <span className="label text-right text-muted-foreground">{t('note')}</span>
            </summary>
            <div className="grid gap-4 border-t border-line p-4">
                <div className="flex flex-wrap items-end gap-4">
                    {pick(left, setLeft, t('left'), 'a')}
                    {pick(right, setRight, t('right'), 'b')}
                    <fieldset className="grid gap-1.5">
                        <legend className="label mb-1.5 text-muted-foreground">{t('mode')}</legend>
                        <div className="flex">
                            {(
                                [
                                    'text',
                                    'plan',
                                ] as const
                            ).map(value => (
                                <Button
                                    key={value}
                                    type="button"
                                    variant={mode === value ? 'default' : 'outline'}
                                    size="sm"
                                    aria-pressed={mode === value}
                                    onClick={() => setMode(value)}
                                    className="h-11 not-first:-ml-px"
                                >
                                    {value === 'text' ? t('byText') : t('byPlan')}
                                </Button>
                            ))}
                        </div>
                    </fieldset>
                </div>
                {!a || !b || a.id === b.id ? (
                    <p className="text-sm text-muted-foreground">{t('pickTwo')}</p>
                ) : mode === 'text' ? (
                    <TextDiff
                        applicationId={applicationId}
                        a={a}
                        b={b}
                    />
                ) : (
                    <PlanTable
                        a={a}
                        b={b}
                    />
                )}
            </div>
        </details>
    )
}

/** The two texts one over the other: what went (−), what came (+), unchanged stretches folded. */
function TextDiff({ applicationId, a, b }: { applicationId: string; a: Cv; b: Cv }) {
    const t = useTranslations('pool.cv.compare')
    const before = useQuery(poolQueries.cvText(browserApi, applicationId, a.id))
    const after = useQuery(poolQueries.cvText(browserApi, applicationId, b.id))
    const [unfolded, setUnfolded] = useState<ReadonlySet<number>>(new Set())
    if (before.isError || after.isError)
        return (
            <p
                role="alert"
                className="flex flex-wrap items-center gap-3 text-sm text-destructive"
            >
                {t('failed')}
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-11"
                    onClick={() => {
                        void before.refetch()
                        void after.refetch()
                    }}
                >
                    {t('retry')}
                </Button>
            </p>
        )
    if (before.data === undefined || after.data === undefined)
        return (
            <p
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
            >
                <Loader2Icon
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                />
                {t('loading')}
            </p>
        )
    const lines = diffLines(before.data, after.data)
    const added = lines.filter(line => line.kind === 'added').length
    const removed = lines.filter(line => line.kind === 'removed').length
    if (added + removed === 0) return <p className="text-sm text-muted-foreground">{t('same')}</p>
    const parts = diffParts(lines)
    const sign = (kind: 'same' | 'removed' | 'added') => (kind === 'removed' ? '−' : kind === 'added' ? '+' : ' ')
    const row = (line: (typeof lines)[number], key: string) => (
        <li
            key={key}
            className={cn(
                'grid grid-cols-[1.5rem_minmax(0,1fr)] px-2 py-0.5',
                line.kind === 'removed' && 'bg-danger-soft',
                line.kind === 'added' && 'bg-ok-soft',
            )}
        >
            <span
                aria-hidden="true"
                className={cn(
                    'select-none text-muted-foreground',
                    line.kind === 'removed' && 'text-destructive',
                    line.kind === 'added' && 'text-ok',
                )}
            >
                {sign(line.kind)}
            </span>
            <span className="wrap-anywhere whitespace-pre-wrap">
                {line.kind !== 'same' && (
                    <span className="sr-only">
                        {t('onlyIn', {
                            version: line.kind === 'removed' ? a.version : b.version,
                        })}{' '}
                    </span>
                )}
                {line.text || '\u00a0'}
            </span>
        </li>
    )
    return (
        <div className="grid gap-2">
            <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>
                    {t('legend', {
                        a: a.version,
                        b: b.version,
                    })}
                </span>
                <span>
                    {t('counts', {
                        added,
                        removed,
                    })}
                </span>
            </p>
            <ol
                aria-label={t('textCaption', {
                    a: a.version,
                    b: b.version,
                })}
                className="grid border border-line py-1 font-mono text-xs leading-5"
            >
                {parts.flatMap((part, index) => {
                    if (part.kind === 'change' || part.lines.length <= FOLD + 2 || unfolded.has(index))
                        return part.lines.map((line, at) => row(line, `${index}-${at}`))
                    // A long unchanged stretch: one line of context at each end, the rest behind a button.
                    const first = index === 0
                    const last = index === parts.length - 1
                    const head = first ? [] : part.lines.slice(0, 1)
                    const tail = last ? [] : part.lines.slice(-1)
                    const hidden = part.lines.length - head.length - tail.length
                    return [
                        ...head.map((line, at) => row(line, `${index}-h${at}`)),
                        <li
                            // A diff of two fixed texts: the position of a stretch is its identity.
                            // biome-ignore lint/suspicious/noArrayIndexKey: the stretches never reorder
                            key={`${index}-fold`}
                            className="px-2 py-0.5"
                        >
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                    setUnfolded(
                                        previous =>
                                            new Set([
                                                ...previous,
                                                index,
                                            ]),
                                    )
                                }
                                className="h-11 w-full justify-start font-mono text-xs text-muted-foreground md:h-8"
                            >
                                {t('unchanged', {
                                    count: hidden,
                                })}
                                {' · '}
                                {t('showUnchanged')}
                            </Button>
                        </li>,
                        ...tail.map((line, at) => row(line, `${index}-t${at}`)),
                    ]
                })}
            </ol>
        </div>
    )
}

/** Two versions by what the API keeps of their making: the plan. */
function PlanTable({ a, b }: { a: Cv; b: Cv }) {
    const t = useTranslations('pool.cv.compare')
    const toggle = useToggleText()
    const { cases, employments } = useProfileNames()
    const caseList = (cv: Cv, employmentId: string) =>
        cv.inputs?.employments.find(item => item.employmentId === employmentId)?.suggested ?? []
    const skillList = (cv: Cv) => cv.inputs?.vacancySkills.map(skill => skill.name).join('; ') || '—'
    const employmentIds = [
        ...new Set(
            [
                a,
                b,
            ].flatMap(cv => cv?.inputs?.employments.map(item => item.employmentId) ?? []),
        ),
    ]
    const rows: {
        label: string
        a: string
        b: string
    }[] = [
        {
            label: t('title'),
            a: a.title ?? '—',
            b: b.title ?? '—',
        },
        {
            label: t('profile'),
            a: String(a.versions.profile ?? '—'),
            b: String(b.versions.profile ?? '—'),
        },
        {
            label: t('vacancy'),
            a: String(a.versions.vacancy ?? '—'),
            b: String(b.versions.vacancy ?? '—'),
        },
        {
            label: t('match'),
            a: a.matchId.slice(0, 8),
            b: b.matchId.slice(0, 8),
        },
        {
            label: t('toggle'),
            a: toggle(a),
            b: toggle(b),
        },
        {
            label: t('pages'),
            a: String(a.pages ?? '—'),
            b: String(b.pages ?? '—'),
        },
        {
            label: t('skills'),
            a: skillList(a),
            b: skillList(b),
        },
        ...employmentIds.map(employmentId => ({
            label: t('cases', {
                employment: employments.get(employmentId) ?? employmentId,
            }),
            a:
                caseList(a, employmentId)
                    .map(caseId => cases.get(caseId)?.title ?? caseId)
                    .join('; ') || '—',
            b:
                caseList(b, employmentId)
                    .map(caseId => cases.get(caseId)?.title ?? caseId)
                    .join('; ') || '—',
        })),
    ]
    return (
        <section
            // Scrolls sideways on a phone, so it takes the keyboard too.
            aria-label={t('caption')}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard (WCAG 2.1.1)
            tabIndex={0}
            className="overflow-x-auto overscroll-x-contain outline-none focus-visible:outline-2 focus-visible:outline-ring"
        >
            <table className="w-full min-w-md text-sm [&_td]:break-words">
                <caption className="sr-only">{t('caption')}</caption>
                <thead>
                    <tr className="text-left">
                        <th
                            scope="col"
                            className="label w-1/4 py-2 pr-3 text-[0.6875rem] text-muted-foreground"
                        >
                            {t('what')}
                        </th>
                        <th
                            scope="col"
                            className="label py-2 pr-3 text-[0.6875rem] text-muted-foreground"
                        >
                            {t('option', {
                                version: a?.version ?? '—',
                            })}
                        </th>
                        <th
                            scope="col"
                            className="label py-2 text-[0.6875rem] text-muted-foreground"
                        >
                            {t('option', {
                                version: b?.version ?? '—',
                            })}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr
                            key={row.label}
                            className={cn('border-t border-line align-top', row.a !== row.b && 'bg-warn-soft')}
                        >
                            <th
                                scope="row"
                                className="py-2 pr-3 text-left text-xs font-normal text-muted-foreground"
                            >
                                {row.label}
                                {row.a !== row.b && <span className="sr-only"> {t('differs')}</span>}
                            </th>
                            <td className="py-2 pr-3 text-xs">{row.a}</td>
                            <td className="py-2 text-xs">{row.b}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </section>
    )
}
