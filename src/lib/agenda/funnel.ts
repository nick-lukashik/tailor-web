import { type FunnelConversion, type FunnelFigures, type FunnelWeek } from '@/lib/api/types'

/** The funnel's figures and conversions, in the order of the sheet «Воронка». */
export const FIGURES = [
    'applied',
    'hr',
    'tech',
    'passed',
    'offers',
] as const satisfies readonly (keyof FunnelFigures)[]

export const CONVERSIONS = [
    'appliedToHr',
    'hrToTech',
    'techPassed',
] as const satisfies readonly FunnelConversion[]

/** `YYYY-MM-DD` of an instant in a zone. */
export function dayIn(at: Date, timeZone: string) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(at)
}

/** The start of the week that holds today in the person's zone, if the funnel has it. */
export function currentWeek(weeks: FunnelWeek[], now: Date, timeZone: string) {
    const today = dayIn(now, timeZone)
    return weeks.find(week => week.start <= today && week.end >= today)?.start ?? null
}

/** A figure the sheet recorded that is not what Tailor counted: both are shown. */
export const recordedDiffers = (week: FunnelWeek, key: keyof FunnelFigures) => {
    const recorded = week.recorded?.[key]
    return recorded !== null && recorded !== undefined && recorded !== week.counted[key]
}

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
