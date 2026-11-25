import { describe, expect, it, test } from 'vitest'
import { type FunnelWeek, type TrackerSettings } from '@/lib/api/types'
import { currentWeek, recordedDiffers, ticksFor } from './funnel'
import { settingsChanges, settingsDraft, settingsInput, settingsProblems } from './settings'
import { interviewProblems, knownZone, timeIn } from './time'

const figures = (applied: number) => ({
    applied,
    hr: 0,
    tech: 0,
    passed: 0,
    offers: 0,
})

const week = (start: string, end: string, recorded: FunnelWeek['recorded'] = null): FunnelWeek => ({
    start,
    end,
    counted: figures(3),
    recorded,
    recordLabels: [],
    figures: figures(3),
    conversions: {
        appliedToHr: null,
        hrToTech: null,
        techPassed: null,
    },
    belowGoal: [],
})

describe('the funnel', () => {
    test.for([
        {
            max: 0,
            ticks: [
                0,
                1,
            ],
        },
        {
            max: 3,
            ticks: [
                0,
                1,
                2,
                3,
            ],
        },
        {
            max: 10,
            ticks: [
                0,
                5,
                10,
            ],
        },
        {
            max: 37,
            ticks: [
                0,
                10,
                20,
                30,
                40,
            ],
        },
        {
            max: 400,
            ticks: [
                0,
                100,
                200,
                300,
                400,
            ],
        },
    ])('ticks up to $max', ({ max, ticks }) => {
        expect(ticksFor(max)).toEqual(ticks)
    })

    it('finds the week of today in the person’s zone', () => {
        const weeks = [
            week('2026-11-16', '2026-11-22'),
            week('2026-11-23', '2026-11-29'),
        ]
        // Sunday 23:30 in Berlin is Monday already in Dubai.
        const late = new Date('2026-11-22T22:30:00Z')
        expect(currentWeek(weeks, late, 'Europe/Berlin')).toBe('2026-11-16')
        expect(currentWeek(weeks, late, 'Asia/Dubai')).toBe('2026-11-23')
        expect(currentWeek(weeks, new Date('2026-12-01T12:00:00Z'), 'UTC')).toBeNull()
    })

    it('tells a recorded figure apart from the counted one', () => {
        const sheet = week('2026-11-09', '2026-11-15', {
            applied: 10,
            hr: null,
            tech: 0,
            passed: 0,
            offers: 0,
        })
        expect(recordedDiffers(sheet, 'applied')).toBe(true)
        expect(recordedDiffers(sheet, 'hr')).toBe(false)
        expect(recordedDiffers(sheet, 'tech')).toBe(false)
        expect(recordedDiffers(week('2026-11-09', '2026-11-15'), 'applied')).toBe(false)
    })
})

describe('interview times', () => {
    it('writes an instant as the zone’s clock', () => {
        expect(timeIn('2026-11-25T15:00:00Z', 'Europe/Berlin')).toBe('16:00')
        expect(timeIn('2026-11-25T23:30:00Z', 'Asia/Dubai')).toBe('03:30')
        expect(timeIn(null, 'UTC')).toBe('')
    })

    test.for([
        {
            zone: 'Europe/Berlin',
            known: true,
        },
        {
            zone: 'UTC',
            known: true,
        },
        {
            zone: 'Mars/Olympus',
            known: false,
        },
        {
            zone: '',
            known: false,
        },
    ])('knows $zone: $known', ({ zone, known }) => {
        expect(knownZone(zone)).toBe(known)
    })

    test.for([
        {
            input: {
                day: '2026-11-25',
                time: '',
                endTime: '',
            },
            problems: {},
        },
        {
            input: {
                day: '',
                time: '10:00',
                endTime: '11:00',
            },
            problems: {
                day: 'dayRequired',
            },
        },
        {
            input: {
                day: '2026-11-25',
                time: '25:00',
                endTime: '',
            },
            problems: {
                time: 'timeInvalid',
            },
        },
        {
            input: {
                day: '2026-11-25',
                time: '',
                endTime: '11:00',
            },
            problems: {
                endTime: 'endWithoutStart',
            },
        },
        {
            input: {
                day: '2026-11-25',
                time: '11:00',
                endTime: '11:00',
            },
            problems: {
                endTime: 'endBeforeStart',
            },
        },
    ])('checks $input', ({ input, problems }) => {
        expect(interviewProblems(input)).toEqual(problems)
    })
})

describe('the settings form', () => {
    const settings: TrackerSettings = {
        timeZone: 'Europe/Berlin',
        followUpDays: 10,
        goals: {
            appliedToHr: 0.08,
            hrToTech: 0.5,
            techPassed: 0.5,
        },
        dailyLimits: {
            C: 2,
            D: 0,
        },
        weekdayTotal: null,
        weekendTotal: 10,
        revision: 1,
    }

    it('round-trips the settings through the form', () => {
        const draft = settingsDraft(settings)
        expect(draft.goals.appliedToHr).toBe('8')
        expect(draft.limits).toEqual({
            A: '',
            B: '',
            C: '2',
            D: '0',
        })
        expect(settingsProblems(draft)).toEqual({})
        expect(settingsInput(draft)).toEqual({
            timeZone: 'Europe/Berlin',
            followUpDays: 10,
            goals: settings.goals,
            dailyLimits: settings.dailyLimits,
            weekdayTotal: null,
            weekendTotal: 10,
        })
    })

    it('sends only what changed', () => {
        const draft = settingsDraft(settings)
        expect(settingsChanges(settings, draft)).toEqual({})
        expect(
            settingsChanges(settings, {
                ...draft,
                followUpDays: '7',
                limits: {
                    ...draft.limits,
                    A: '3',
                },
            }),
        ).toEqual({
            followUpDays: 7,
            dailyLimits: {
                A: 3,
                C: 2,
                D: 0,
            },
        })
    })

    it('reads a comma as a point in a goal', () => {
        const draft = settingsDraft(settings)
        expect(
            settingsInput({
                ...draft,
                goals: {
                    ...draft.goals,
                    appliedToHr: '7,5',
                },
            }).goals?.appliedToHr,
        ).toBe(0.075)
    })

    it('names what holds the form back', () => {
        const draft = settingsDraft(settings)
        expect(
            settingsProblems({
                ...draft,
                timeZone: 'Nowhere/City',
                followUpDays: '0',
                goals: {
                    ...draft.goals,
                    hrToTech: '120',
                },
                limits: {
                    ...draft.limits,
                    A: '1.5',
                },
                weekendTotal: 'many',
            }),
        ).toEqual({
            timeZone: {
                kind: 'zone',
            },
            followUpDays: {
                kind: 'range',
                min: 1,
                max: 90,
            },
            hrToTech: {
                kind: 'range',
                min: 0,
                max: 100,
            },
            limitA: {
                kind: 'whole',
            },
            weekendTotal: {
                kind: 'range',
                min: 0,
                max: 200,
            },
        })
    })
})
