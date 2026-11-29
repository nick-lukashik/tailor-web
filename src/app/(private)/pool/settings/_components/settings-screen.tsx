'use client'

import { Button } from '@nick-lukashik/ui/button'
import { Input } from '@nick-lukashik/ui/input'
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type FormEvent, useId, useState } from 'react'
import { toast } from 'sonner'
import { type SettingsDraft, settingsChanges, settingsDraft, settingsProblems } from '@/lib/agenda/settings'
import { agendaApi, agendaQueries } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { poolKeys } from '@/lib/api/pool'
import { type TrackerSettings } from '@/lib/api/types'
import { CONTROL, Field } from '../../_components/form-bits'

const GROUPS = [
    'A',
    'B',
    'C',
    'D',
] as const

/** The tracker's settings: the zone, when "No answer?" comes, the funnel's goals, the day's limits. */
export function SettingsScreen() {
    const t = useTranslations('agenda.settings')
    const settings = useQuery(agendaQueries.settings(browserApi))
    if (settings.isPending) return <Skeleton className="h-96 w-full max-w-3xl" />
    if (settings.isError)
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
                    onClick={() => void settings.refetch()}
                    className="h-11"
                >
                    {t('retry')}
                </Button>
            </div>
        )
    return (
        <SettingsForm
            key={settings.data.revision}
            settings={settings.data}
        />
    )
}

function SettingsForm({ settings }: { settings: TrackerSettings }) {
    const t = useTranslations('agenda.settings')
    const conversion = useTranslations('agenda.funnel.conversions')
    const id = useId()
    const queryClient = useQueryClient()
    const [draft, setDraft] = useState<SettingsDraft>(() => settingsDraft(settings))
    const [tried, setTried] = useState(false)
    const problems = settingsProblems(draft)
    const save = useMutation({
        mutationFn: () => agendaApi.updateSettings(browserApi, settingsChanges(settings, draft)),
        onSuccess: next => {
            toast.success(t('saved'))
            queryClient.setQueryData(agendaQueries.settings(browserApi).queryKey, next)
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
        },
        onError: () => toast.error(t('failed')),
    })
    const message = (key: string) => {
        const problem = problems[key]
        if (!tried || !problem) return null
        if (problem.kind === 'zone') return t('zoneInvalid')
        if (problem.kind === 'whole') return t('whole')
        return t('range', {
            min: problem.min,
            max: problem.max,
        })
    }
    const submit = (event: FormEvent) => {
        event.preventDefault()
        setTried(true)
        const first = Object.keys(problems)[0]
        if (first) {
            document.getElementById(`${id}-${first}`)?.focus()
            return
        }
        if (Object.keys(settingsChanges(settings, draft)).length === 0) {
            toast(t('unchanged'))
            return
        }
        save.mutate()
    }
    const number = (key: string, value: string, set: (value: string) => void, label: string, help?: string) => (
        <Field
            id={`${id}-${key}`}
            label={label}
            help={help}
            error={message(key)}
        >
            {props => (
                <Input
                    {...props}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={value}
                    onChange={event => set(event.target.value)}
                    onBlur={event => set(event.target.value.trim())}
                    className={`${CONTROL} w-32`}
                />
            )}
        </Field>
    )
    const set = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) =>
        setDraft(previous => ({
            ...previous,
            [key]: value,
        }))
    return (
        <form
            onSubmit={submit}
            noValidate
            className="grid max-w-3xl gap-8"
        >
            <fieldset className="grid gap-4">
                <Field
                    id={`${id}-timeZone`}
                    label={t('timeZone')}
                    help={t('timeZoneHelp')}
                    error={message('timeZone')}
                >
                    {props => (
                        <Input
                            {...props}
                            value={draft.timeZone}
                            autoComplete="off"
                            spellCheck={false}
                            translate="no"
                            onChange={event => set('timeZone', event.target.value)}
                            onBlur={event => set('timeZone', event.target.value.trim())}
                            className={`${CONTROL} max-w-sm`}
                        />
                    )}
                </Field>
                {number(
                    'followUpDays',
                    draft.followUpDays,
                    value => set('followUpDays', value),
                    t('followUpDays'),
                    t('followUpDaysHelp'),
                )}
            </fieldset>
            <fieldset className="grid gap-3">
                <legend className="display mb-1 text-2xl">{t('goals.title')}</legend>
                <p className="text-xs text-muted-foreground">{t('goals.help')}</p>
                <div className="grid gap-4 sm:grid-cols-3">
                    {(
                        [
                            'appliedToHr',
                            'hrToTech',
                            'techPassed',
                        ] as const
                    ).map(key => (
                        <div key={key}>
                            {number(
                                key,
                                draft.goals[key],
                                value =>
                                    set('goals', {
                                        ...draft.goals,
                                        [key]: value,
                                    }),
                                conversion(key),
                            )}
                        </div>
                    ))}
                </div>
            </fieldset>
            <fieldset className="grid gap-3">
                <legend className="display mb-1 text-2xl">{t('limits.title')}</legend>
                <p className="text-xs text-muted-foreground">{t('limits.help')}</p>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    {GROUPS.map(group => (
                        <div key={group}>
                            {number(
                                `limit${group}`,
                                draft.limits[group],
                                value =>
                                    set('limits', {
                                        ...draft.limits,
                                        [group]: value,
                                    }),
                                t('limits.group', {
                                    group,
                                }),
                            )}
                        </div>
                    ))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    {number(
                        'weekdayTotal',
                        draft.weekdayTotal,
                        value => set('weekdayTotal', value),
                        t('limits.weekday'),
                    )}
                    {number(
                        'weekendTotal',
                        draft.weekendTotal,
                        value => set('weekendTotal', value),
                        t('limits.weekend'),
                    )}
                </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3">
                <Button
                    type="submit"
                    disabled={save.isPending}
                    aria-busy={save.isPending || undefined}
                    className="h-11"
                >
                    {save.isPending && (
                        <Loader2Icon
                            aria-hidden="true"
                            className="animate-spin motion-reduce:animate-none"
                        />
                    )}
                    {t('save')}
                </Button>
            </div>
        </form>
    )
}
