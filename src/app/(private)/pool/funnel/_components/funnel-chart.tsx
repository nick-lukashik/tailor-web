'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { type FunnelWeek } from '@/lib/api/types'

const HEIGHT = 220
const TOP = 28
const BOTTOM = 28
const LEFT = 32
const BAR = 24

/** Clean ticks for a count axis: 0 and up to four steps of 1, 2, 5 × 10ⁿ. */
export function ticksFor(max: number): number[] {
    if (max <= 0)
        return [
            0,
            1,
        ]
    const raw = max / 4
    const power = 10 ** Math.floor(Math.log10(raw))
    const step =
        ([
            1,
            2,
            5,
            10,
        ].find(factor => factor * power >= raw) ?? 10) * power
    const top = Math.ceil(max / step) * step
    return Array.from(
        {
            length: Math.round(top / step) + 1,
        },
        (_, index) => index * step,
    )
}

/** A column with a 4 px rounded top and a square foot on the baseline. */
const column = (x: number, y: number, width: number, height: number) => {
    const r = Math.min(4, height, width / 2)
    return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`
}

/**
 * Applications per week as columns: one series in the kit's foreground, a week whose figure comes
 * from the sheet in the softer grey (the legend says which), the current week labelled on its cap.
 * Drawn in SVG with attributes only (the CSP refuses style attributes), sized to its box after
 * hydration. Each column takes hover and keyboard focus and says its week and count; the table
 * below holds every figure.
 */
export function FunnelChart({
    weeks,
    currentStart,
    weekLabel,
}: {
    weeks: FunnelWeek[]
    currentStart: string | null
    weekLabel: (week: FunnelWeek, style: 'short' | 'long') => string
}) {
    const t = useTranslations('agenda.funnel.chart')
    const box = useRef<HTMLDivElement>(null)
    const [width, setWidth] = useState(640)
    const [active, setActive] = useState<number | null>(null)
    useEffect(() => {
        const element = box.current
        if (!element) return
        const observer = new ResizeObserver(entries => setWidth(Math.max(280, entries[0]?.contentRect.width ?? 640)))
        observer.observe(element)
        return () => observer.disconnect()
    }, [])
    const values = weeks.map(week => week.figures.applied)
    const ticks = ticksFor(Math.max(...values, 0))
    const top = ticks.at(-1) ?? 1
    const plot = HEIGHT - TOP - BOTTOM
    const band = (width - LEFT) / Math.max(1, weeks.length)
    const bar = Math.min(BAR, band * 0.6)
    const y = (value: number) => TOP + plot - (value / top) * plot
    const fromSheet = (week: FunnelWeek) => week.recorded?.applied !== null && week.recorded?.applied !== undefined
    const max = Math.max(...values)
    const shown = active ?? null
    const anySheet = weeks.some(fromSheet)
    return (
        <figure className="grid gap-3">
            <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="label text-muted-foreground">{t('title')}</span>
                {/* Two sources, one series: the legend names both, so the grey is never colour alone. */}
                <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
                    <span className="inline-flex items-center gap-1.5">
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 10 10"
                            className="size-2.5"
                        >
                            <rect
                                width="10"
                                height="10"
                                rx="2"
                                className="fill-foreground"
                            />
                        </svg>
                        Tailor
                    </span>
                    {anySheet && (
                        <span className="inline-flex items-center gap-1.5">
                            <svg
                                aria-hidden="true"
                                viewBox="0 0 10 10"
                                className="size-2.5"
                            >
                                <rect
                                    width="10"
                                    height="10"
                                    rx="2"
                                    className="fill-muted-foreground"
                                />
                            </svg>
                            {t('fromSheet').replace(/^, /, '')}
                        </span>
                    )}
                </span>
            </figcaption>
            <div
                ref={box}
                className="relative"
            >
                {max === 0 ? (
                    <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">
                        {t('empty')}
                    </p>
                ) : (
                    <svg
                        width={width}
                        height={HEIGHT}
                        viewBox={`0 0 ${width} ${HEIGHT}`}
                        role="presentation"
                        className="block max-w-full overflow-visible"
                    >
                        {ticks.map(tick => (
                            <g key={tick}>
                                <line
                                    x1={LEFT}
                                    x2={width}
                                    y1={y(tick)}
                                    y2={y(tick)}
                                    className={tick === 0 ? 'stroke-muted-foreground' : 'stroke-line'}
                                    strokeWidth="1"
                                    shapeRendering="crispEdges"
                                />
                                <text
                                    x={LEFT - 8}
                                    y={y(tick)}
                                    textAnchor="end"
                                    dominantBaseline="middle"
                                    className="fill-muted-foreground font-mono text-[10px] tabular-nums"
                                >
                                    {tick}
                                </text>
                            </g>
                        ))}
                        {weeks.map((week, index) => {
                            const value = week.figures.applied
                            const x = LEFT + index * band + (band - bar) / 2
                            const current = week.start === currentStart
                            const label = t('bar', {
                                week: weekLabel(week, 'long'),
                                count: value,
                                source: fromSheet(week) ? t('fromSheet') : '',
                            })
                            return (
                                // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: a column is focusable only to show its tip; to a screen reader it is one image with its week and count
                                <g
                                    key={week.start}
                                    tabIndex={0}
                                    role="img"
                                    aria-label={label}
                                    onPointerEnter={() => setActive(index)}
                                    onPointerLeave={() => setActive(null)}
                                    onFocus={() => setActive(index)}
                                    onBlur={() => setActive(null)}
                                    className="outline-none [&:focus-visible>rect.hit]:stroke-ring"
                                >
                                    {/* The hit target is the whole band, not the painted column. */}
                                    <rect
                                        className="hit fill-transparent"
                                        x={LEFT + index * band}
                                        y={TOP - 8}
                                        width={band}
                                        height={plot + 8}
                                        strokeWidth="2"
                                    />
                                    {value > 0 && (
                                        <path
                                            d={column(x, y(value), bar, TOP + plot - y(value))}
                                            className={
                                                fromSheet(week)
                                                    ? 'fill-muted-foreground'
                                                    : active === index
                                                      ? 'fill-soft'
                                                      : 'fill-foreground'
                                            }
                                        />
                                    )}
                                    {(current || value === max) && value > 0 && shown !== index && (
                                        <text
                                            x={x + bar / 2}
                                            y={y(value) - 6}
                                            textAnchor="middle"
                                            className="fill-foreground font-mono text-[11px] tabular-nums"
                                        >
                                            {value}
                                        </text>
                                    )}
                                    <text
                                        x={x + bar / 2}
                                        y={HEIGHT - 8}
                                        textAnchor="middle"
                                        className={
                                            current
                                                ? 'fill-foreground font-mono text-[10px] font-bold'
                                                : 'fill-muted-foreground font-mono text-[10px]'
                                        }
                                    >
                                        {weekLabel(week, 'short')}
                                    </text>
                                </g>
                            )
                        })}
                    </svg>
                )}
                {/* The tip repeats a column's own name, so assistive tech skips it. */}
                {max > 0 && shown !== null && weeks[shown] && (
                    <svg
                        aria-hidden="true"
                        width={width}
                        height={HEIGHT}
                        viewBox={`0 0 ${width} ${HEIGHT}`}
                        className="pointer-events-none absolute inset-0 overflow-visible"
                    >
                        <Tip
                            x={LEFT + shown * band + band / 2}
                            y={y(weeks[shown].figures.applied)}
                            width={width}
                            value={weeks[shown].figures.applied}
                            label={weekLabel(weeks[shown], 'long')}
                        />
                    </svg>
                )}
            </div>
        </figure>
    )
}

/** The value first, strong; the week after, quieter: drawn above the column, kept inside the chart. */
function Tip({ x, y, width, value, label }: { x: number; y: number; width: number; value: number; label: string }) {
    const boxWidth = Math.max(96, label.length * 6.4 + 24)
    const left = Math.min(Math.max(LEFT, x - boxWidth / 2), width - boxWidth)
    const top = Math.max(0, y - 46)
    return (
        <g pointerEvents="none">
            <rect
                x={left}
                y={top}
                width={boxWidth}
                height={38}
                className="fill-background stroke-foreground"
                strokeWidth="1"
            />
            <text
                x={left + 10}
                y={top + 16}
                className="fill-foreground font-mono text-[12px] font-bold tabular-nums"
            >
                {value}
            </text>
            <text
                x={left + 10}
                y={top + 30}
                className="fill-muted-foreground font-mono text-[10px]"
            >
                {label}
            </text>
        </g>
    )
}
