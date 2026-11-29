'use client'

import { Button } from '@nick-lukashik/ui/button'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useQuery } from '@tanstack/react-query'
import { useFormatter, useTranslations } from 'next-intl'
import { CONVERSIONS, currentWeek, FIGURES, recordedDiffers } from '@/lib/agenda/funnel'
import { agendaQueries } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { type Funnel, type FunnelConversion, type FunnelWeek } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { useDay } from '../../_components/agenda-bits'
import { FunnelChart } from './funnel-chart'

/**
 * The weekly funnel, what the sheet «Воронка» did: since when, the conversions against their goals
 * as a meter list, applications per week as a chart, every week in a table (the sheet's figure and
 * Tailor's count side by side where both exist), and the sheet's estimate of months on its own.
 */
export function FunnelScreen() {
    const t = useTranslations('agenda.funnel')
    const funnel = useQuery(agendaQueries.funnel(browserApi))
    if (funnel.isPending)
        return (
            <div className="grid gap-4">
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-56 w-full" />
            </div>
        )
    if (funnel.isError)
        return (
            <div
                role="alert"
                className="grid justify-items-start gap-3 border border-destructive px-4 py-3 text-sm text-destructive"
            >
                {t('error')}
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void funnel.refetch()}
                    className="h-11"
                >
                    {t('retry')}
                </Button>
            </div>
        )
    return <Ready funnel={funnel.data} />
}

function usePercent() {
    const format = useFormatter()
    return (value: number) =>
        format.number(value, {
            style: 'percent',
            maximumFractionDigits: 1,
        })
}

function Ready({ funnel }: { funnel: Funnel }) {
    const t = useTranslations('agenda.funnel')
    const day = useDay()
    const current = currentWeek(funnel.weeks, new Date(), funnel.timeZone)
    const weekLabel = (week: FunnelWeek, style: 'short' | 'long') =>
        style === 'short'
            ? day(week.start, 'weekday').replace(/^\S+\s/, '')
            : t('table.weekValue', {
                  from: day(week.start, 'weekday'),
                  to: day(week.end, 'weekday'),
              })
    return (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-10">
            <section
                aria-labelledby="total-title"
                className="grid gap-5"
            >
                <h2
                    id="total-title"
                    className="display text-3xl"
                >
                    {t('total.title', {
                        from: day(funnel.total.from),
                    })}
                </h2>
                <dl
                    aria-label={t('total.figuresLabel', {
                        from: day(funnel.total.from),
                    })}
                    className="grid grid-cols-2 gap-px border border-foreground bg-foreground sm:grid-cols-5"
                >
                    {FIGURES.map(key => (
                        <div
                            key={key}
                            className="grid gap-1 bg-background px-4 py-3"
                        >
                            <dt className="label text-muted-foreground">{t(`figures.${key}`)}</dt>
                            <dd className="display text-4xl">{funnel.total.figures[key]}</dd>
                        </div>
                    ))}
                </dl>
                <Conversions
                    values={funnel.total.conversions}
                    goals={funnel.goals}
                    below={funnel.total.belowGoal}
                />
            </section>

            <FunnelChart
                weeks={funnel.weeks}
                currentStart={current}
                weekLabel={weekLabel}
            />

            <WeekTable
                funnel={funnel}
                current={current}
                weekLabel={weekLabel}
            />

            {funnel.periods.length > 0 && <Periods funnel={funnel} />}
        </div>
    )
}

/** Each conversion against its goal: a name, a bar with the goal marked, the figure and a word. */
function Conversions({
    values,
    goals,
    below,
}: {
    values: Record<FunnelConversion, number | null>
    goals: Funnel['goals']
    below: FunnelConversion[]
}) {
    const t = useTranslations('agenda.funnel')
    const percent = usePercent()
    return (
        <ul className="grid gap-3">
            {CONVERSIONS.map(key => {
                const value = values[key]
                const goal = goals[key] ?? 0
                const state = value === null ? t('noData') : below.includes(key) ? t('below') : t('met')
                // The scale reaches past the goal, so a goal met never fills the whole bar.
                const scale = Math.max(goal * 2, value ?? 0, 0.01)
                return (
                    <li
                        key={key}
                        className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[12rem_minmax(0,1fr)_14rem] sm:items-center"
                    >
                        <span className="text-sm font-bold">{t(`conversions.${key}`)}</span>
                        <meter
                            className="sr-only"
                            aria-label={t('meterLabel', {
                                name: t(`conversions.${key}`),
                                value: value === null ? '—' : percent(value),
                                goal: percent(goal),
                                state,
                            })}
                            min={0}
                            max={scale}
                            value={value ?? 0}
                        />
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 100 8"
                            preserveAspectRatio="none"
                            className="h-2 w-full"
                        >
                            <rect
                                width="100"
                                height="8"
                                className="fill-line"
                            />
                            {value !== null && value > 0 && (
                                <rect
                                    width={(value / scale) * 100}
                                    height="8"
                                    className={below.includes(key) ? 'fill-warn' : 'fill-ok'}
                                />
                            )}
                            {/* The goal: a white tick across the bar. */}
                            <rect
                                x={(goal / scale) * 100 - 0.4}
                                width="0.8"
                                height="8"
                                className="fill-foreground"
                            />
                        </svg>
                        <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                            <span className="font-mono font-bold tabular-nums">
                                {value === null ? '—' : percent(value)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {t('goal', {
                                    goal: percent(goal),
                                })}
                            </span>
                            <span
                                className={cn(
                                    'text-xs',
                                    value === null
                                        ? 'text-muted-foreground'
                                        : below.includes(key)
                                          ? 'text-warn'
                                          : 'text-ok',
                                )}
                            >
                                {state}
                            </span>
                        </span>
                    </li>
                )
            })}
        </ul>
    )
}

function WeekTable({
    funnel,
    current,
    weekLabel,
}: {
    funnel: Funnel
    current: string | null
    weekLabel: (week: FunnelWeek, style: 'short' | 'long') => string
}) {
    const t = useTranslations('agenda.funnel')
    const percent = usePercent()
    const head = 'label px-3 py-2 text-left text-[0.6875rem] font-normal whitespace-nowrap text-muted-foreground'
    return (
        <section
            aria-label={t('table.caption')}
            // A wide table scrolls inside its box on a phone, and takes the keyboard to do it.
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard (WCAG 2.1.1)
            tabIndex={0}
            className="min-w-0 overflow-x-auto overscroll-x-contain border border-foreground outline-none focus-visible:outline-2 focus-visible:outline-ring"
        >
            <table className="w-full min-w-3xl text-sm">
                <caption className="sr-only">{t('table.caption')}</caption>
                <thead>
                    <tr className="border-b border-foreground">
                        <th
                            scope="col"
                            className={head}
                        >
                            {t('table.week')}
                        </th>
                        {FIGURES.map(key => (
                            <th
                                key={key}
                                scope="col"
                                className={cn(head, 'text-right')}
                            >
                                {t(`figures.${key}`)}
                            </th>
                        ))}
                        {CONVERSIONS.map(key => (
                            <th
                                key={key}
                                scope="col"
                                className={cn(head, 'text-right')}
                            >
                                {t(`conversions.${key}`)}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {funnel.weeks.map(week => (
                        <tr
                            key={week.start}
                            className={cn('border-t border-line align-top', week.start === current && 'bg-secondary')}
                        >
                            <th
                                scope="row"
                                className="px-3 py-2 text-left font-normal whitespace-nowrap"
                            >
                                <span className="block">{weekLabel(week, 'long')}</span>
                                {week.start === current && (
                                    <span className="block text-xs text-muted-foreground">{t('table.current')}</span>
                                )}
                                {week.recordLabels.length > 0 && (
                                    <span className="block text-xs text-muted-foreground">
                                        {t('table.sheetRow', {
                                            labels: week.recordLabels.join(', '),
                                        })}
                                    </span>
                                )}
                            </th>
                            {FIGURES.map(key => (
                                <td
                                    key={key}
                                    className="px-3 py-2 text-right font-mono tabular-nums"
                                >
                                    {recordedDiffers(week, key) ? (
                                        <span className="grid justify-items-end">
                                            <span>{week.figures[key]}</span>
                                            <span className="text-[0.6875rem] text-muted-foreground">
                                                {t('table.sources', {
                                                    recorded: week.recorded?.[key] ?? '—',
                                                    counted: week.counted[key],
                                                })}
                                            </span>
                                        </span>
                                    ) : (
                                        week.figures[key]
                                    )}
                                </td>
                            ))}
                            {CONVERSIONS.map(key => {
                                const value = week.conversions[key]
                                const low = week.belowGoal.includes(key)
                                return (
                                    <td
                                        key={key}
                                        className={cn(
                                            'px-3 py-2 text-right font-mono tabular-nums',
                                            low && 'text-warn',
                                        )}
                                    >
                                        {value === null ? '—' : percent(value)}
                                        {low && (
                                            <>
                                                <span aria-hidden="true"> ↓</span>
                                                <span className="sr-only"> {t('table.belowMark')}</span>
                                            </>
                                        )}
                                    </td>
                                )
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </section>
    )
}

function Periods({ funnel }: { funnel: Funnel }) {
    const t = useTranslations('agenda.funnel')
    const percent = usePercent()
    const day = useDay()
    return (
        <section
            aria-labelledby="periods-title"
            className="grid gap-3"
        >
            <div className="grid gap-1">
                <h2
                    id="periods-title"
                    className="display text-3xl"
                >
                    {t('periods.title')}
                </h2>
                <p className="text-sm text-muted-foreground">{t('periods.note')}</p>
            </div>
            <ul className="grid gap-3">
                {funnel.periods.map(period => (
                    <li
                        key={`${period.label}-${period.from}`}
                        className="grid gap-3 border border-dashed border-foreground p-4"
                    >
                        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="font-bold">{period.label}</span>
                            <span className="text-xs text-muted-foreground">
                                {day(period.from)} – {day(period.to)}
                            </span>
                            {period.estimate && (
                                <span className="label border border-line px-1.5 text-[0.625rem] text-muted-foreground">
                                    {t('periods.estimate')}
                                </span>
                            )}
                        </p>
                        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-8">
                            {FIGURES.map(key => (
                                <div
                                    key={key}
                                    className="grid gap-0.5"
                                >
                                    <dt className="label text-[0.625rem] text-muted-foreground">
                                        {t(`figures.${key}`)}
                                    </dt>
                                    <dd className="font-mono text-lg tabular-nums">{period.figures[key]}</dd>
                                </div>
                            ))}
                            {CONVERSIONS.map(key => {
                                const value = period.conversions[key]
                                const low = period.belowGoal.includes(key)
                                return (
                                    <div
                                        key={key}
                                        className="grid gap-0.5"
                                    >
                                        <dt className="label text-[0.625rem] text-muted-foreground">
                                            {t(`conversions.${key}`)}
                                        </dt>
                                        <dd className={cn('font-mono text-lg tabular-nums', low && 'text-warn')}>
                                            {value === null ? '—' : percent(value)}
                                            {low && (
                                                <>
                                                    <span aria-hidden="true"> ↓</span>
                                                    <span className="sr-only"> {t('table.belowMark')}</span>
                                                </>
                                            )}
                                        </dd>
                                    </div>
                                )
                            })}
                        </dl>
                    </li>
                ))}
            </ul>
        </section>
    )
}
