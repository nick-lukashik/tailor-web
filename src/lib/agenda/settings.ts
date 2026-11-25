import { type TrackerSettings, type UpdateTrackerSettingsInput } from '@/lib/api/types'
import { knownZone } from './time'

const GROUPS = [
    'A',
    'B',
    'C',
    'D',
] as const
const GOALS = [
    'appliedToHr',
    'hrToTech',
    'techPassed',
] as const

/** The settings as the form holds them: text, as typed; goals in percent. */
export type SettingsDraft = {
    timeZone: string
    followUpDays: string
    goals: Record<(typeof GOALS)[number], string>
    limits: Record<(typeof GROUPS)[number], string>
    weekdayTotal: string
    weekendTotal: string
}

export type SettingsProblem =
    | {
          kind: 'zone'
      }
    | {
          kind: 'whole'
      }
    | {
          kind: 'range'
          min: number
          max: number
      }

const percent = (share: number) => String(Math.round(share * 1000) / 10)

export function settingsDraft(settings: TrackerSettings): SettingsDraft {
    return {
        timeZone: settings.timeZone,
        followUpDays: String(settings.followUpDays),
        goals: Object.fromEntries(
            GOALS.map(key => [
                key,
                percent(settings.goals[key] ?? 0),
            ]),
        ) as SettingsDraft['goals'],
        limits: Object.fromEntries(
            GROUPS.map(group => [
                group,
                settings.dailyLimits[group] === undefined ? '' : String(settings.dailyLimits[group]),
            ]),
        ) as SettingsDraft['limits'],
        weekdayTotal: settings.weekdayTotal === null ? '' : String(settings.weekdayTotal),
        weekendTotal: settings.weekendTotal === null ? '' : String(settings.weekendTotal),
    }
}

/** A typed number: commas as points, blanks trimmed. */
const read = (value: string) => Number(value.trim().replace(',', '.'))

/** What holds the form back, by field id; none when it may be sent. */
export function settingsProblems(draft: SettingsDraft): Record<string, SettingsProblem> {
    const problems: Record<string, SettingsProblem> = {}
    const whole = (key: string, value: string, min: number, max: number, optional: boolean) => {
        if (optional && value.trim() === '') return
        const number = read(value)
        if (!Number.isInteger(number))
            problems[key] =
                value.trim() === '' || Number.isNaN(number)
                    ? {
                          kind: 'range',
                          min,
                          max,
                      }
                    : {
                          kind: 'whole',
                      }
        else if (number < min || number > max)
            problems[key] = {
                kind: 'range',
                min,
                max,
            }
    }
    if (!knownZone(draft.timeZone))
        problems.timeZone = {
            kind: 'zone',
        }
    whole('followUpDays', draft.followUpDays, 1, 90, false)
    for (const key of GOALS) {
        const number = read(draft.goals[key])
        if (draft.goals[key].trim() === '' || Number.isNaN(number) || number < 0 || number > 100)
            problems[key] = {
                kind: 'range',
                min: 0,
                max: 100,
            }
    }
    for (const group of GROUPS) whole(`limit${group}`, draft.limits[group], 0, 100, true)
    whole('weekdayTotal', draft.weekdayTotal, 0, 200, true)
    whole('weekendTotal', draft.weekendTotal, 0, 200, true)
    return problems
}

/** The draft as the API takes it: goals as shares, empty limits left out (no limit), empty totals null. */
export function settingsInput(draft: SettingsDraft): UpdateTrackerSettingsInput {
    const total = (value: string) => (value.trim() === '' ? null : read(value))
    return {
        timeZone: draft.timeZone.trim(),
        followUpDays: read(draft.followUpDays),
        goals: Object.fromEntries(
            GOALS.map(key => [
                key,
                Math.round(read(draft.goals[key]) * 10) / 1000,
            ]),
        ),
        dailyLimits: Object.fromEntries(
            GROUPS.filter(group => draft.limits[group].trim() !== '').map(group => [
                group,
                read(draft.limits[group]),
            ]),
        ),
        weekdayTotal: total(draft.weekdayTotal),
        weekendTotal: total(draft.weekendTotal),
    }
}

/** Only what the draft changes against the saved settings: the PATCH leaves the rest as it is. */
export function settingsChanges(settings: TrackerSettings, draft: SettingsDraft): UpdateTrackerSettingsInput {
    const input = settingsInput(draft)
    return Object.fromEntries(
        Object.entries(input).filter(
            ([key, value]) => JSON.stringify(value) !== JSON.stringify(settings[key as keyof TrackerSettings]),
        ),
    ) as UpdateTrackerSettingsInput
}
