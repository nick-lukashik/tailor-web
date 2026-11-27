import { type TrackerSettings, type UpdateTrackerSettingsInput } from '@/lib/api/types'
import { knownZone } from './time'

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
    }
}

/** A typed number: commas as points, blanks trimmed. */
const read = (value: string) => Number(value.trim().replace(',', '.'))

/** What holds the form back, by field id; none when it may be sent. */
export function settingsProblems(draft: SettingsDraft): Record<string, SettingsProblem> {
    const problems: Record<string, SettingsProblem> = {}
    const whole = (key: string, value: string, min: number, max: number) => {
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
    whole('followUpDays', draft.followUpDays, 1, 90)
    for (const key of GOALS) {
        const number = read(draft.goals[key])
        if (draft.goals[key].trim() === '' || Number.isNaN(number) || number < 0 || number > 100)
            problems[key] = {
                kind: 'range',
                min: 0,
                max: 100,
            }
    }
    return problems
}

/** The draft as the API takes it: goals as shares. */
export function settingsInput(draft: SettingsDraft): UpdateTrackerSettingsInput {
    return {
        timeZone: draft.timeZone.trim(),
        followUpDays: read(draft.followUpDays),
        goals: Object.fromEntries(
            GOALS.map(key => [
                key,
                Math.round(read(draft.goals[key]) * 10) / 1000,
            ]),
        ),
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
