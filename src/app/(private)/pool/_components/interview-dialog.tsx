'use client'

import { Button } from '@nick-lukashik/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@nick-lukashik/ui/dialog'
import { Input } from '@nick-lukashik/ui/input'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type FormEvent, useId, useState } from 'react'
import { toast } from 'sonner'
import { interviewProblems, knownZone, timeIn } from '@/lib/agenda/time'
import { agendaApi } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolApi, poolKeys } from '@/lib/api/pool'
import { type ApplicationStatus, type Interview, type InterviewResult, type InterviewStage } from '@/lib/api/types'
import { CONTROL, Field, SELECT } from './form-bits'

const STAGES: InterviewStage[] = [
    'hr',
    'tech',
    'live_coding',
    'test_task',
    'final',
    'offer',
]
const RESULTS: InterviewResult[] = [
    'waiting',
    'passed',
    'rejected',
    'ghosted',
    'cancelled',
]

type Draft = {
    day: string
    time: string
    endTime: string
    timeZone: string
    stage: InterviewStage
    result: InterviewResult | ''
    issues: string
    reason: string
    next: string
}

const draftOf = (interview: Interview | null, timeZone: string, today: string): Draft =>
    interview
        ? {
              day: interview.day,
              time: timeIn(interview.startsAt, interview.timeZone),
              endTime: timeIn(interview.endsAt, interview.timeZone),
              timeZone: interview.timeZone,
              stage: interview.stage,
              result: interview.result ?? '',
              issues: interview.issues,
              reason: interview.reason,
              next: interview.next,
          }
        : {
              day: today,
              time: '',
              endTime: '',
              timeZone,
              stage: 'hr',
              result: '',
              issues: '',
              reason: '',
              next: '',
          }

/**
 * An interview of an application, every field of the sheet «Собеседования»: the day, the start
 * and end in the zone they were agreed in, the stage, the result, where it went wrong, the reason
 * of a no, the next step. Saving says when the backend moved the application on.
 */
export function InterviewDialog({
    open,
    onClose,
    applicationId,
    applicationName,
    status,
    interview,
    timeZone,
    today,
}: {
    open: boolean
    onClose: () => void
    applicationId: string
    applicationName: string
    /** The application's status before the save: a different one after it is announced. */
    status: ApplicationStatus
    interview: Interview | null
    /** The person's zone: a new interview's time is in it unless changed. */
    timeZone: string
    today: string
}) {
    const t = useTranslations('agenda.interviews.form')
    const stages = useTranslations('agenda.stages')
    const results = useTranslations('agenda.results')
    const statuses = useTranslations('pool.statuses')
    const id = useId()
    const queryClient = useQueryClient()
    const [draft, setDraft] = useState<Draft>(() => draftOf(interview, timeZone, today))
    const [tried, setTried] = useState(false)
    const problems = interviewProblems(draft)
    const zoneBad = !knownZone(draft.timeZone)
    const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
        setDraft(previous => ({
            ...previous,
            [key]: value,
        }))
    const save = useMutation({
        mutationFn: async () => {
            const body = {
                day: draft.day,
                time: draft.time || null,
                endTime: draft.endTime || null,
                timeZone: draft.timeZone.trim(),
                stage: draft.stage,
                result: draft.result || null,
                issues: draft.issues.trim(),
                reason: draft.reason.trim(),
                next: draft.next.trim(),
            }
            if (interview)
                await agendaApi.updateInterview(browserApi, interview.id, {
                    ...body,
                    baseRevision: interview.revision,
                })
            else await agendaApi.addInterview(browserApi, applicationId, body)
            return poolApi.get(browserApi, applicationId)
        },
        onSuccess: view => {
            toast.success(t('saved'))
            if (view.application.status !== status)
                toast(
                    t('moved', {
                        status: statuses(view.application.status),
                    }),
                )
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            })
            onClose()
        },
        onError: error => {
            if (isApiError(error) && error.status === 409) {
                toast.error(t('conflict'))
                void queryClient.invalidateQueries({
                    queryKey: poolKeys.all,
                })
                onClose()
            } else toast.error(t('failed'))
        },
    })
    const submit = (event: FormEvent) => {
        event.preventDefault()
        setTried(true)
        if (Object.keys(problems).length > 0 || zoneBad) {
            // The first field that holds it back takes the focus.
            const first =
                (
                    [
                        'day',
                        'time',
                        'endTime',
                    ] as const
                ).find(key => problems[key]) ?? 'timeZone'
            document.getElementById(`${id}-${first}`)?.focus()
            return
        }
        save.mutate()
    }
    const error = (key: 'day' | 'time' | 'endTime') => (tried && problems[key] ? t(problems[key]) : null)
    return (
        <Dialog
            open={open}
            onOpenChange={next => {
                if (!next) onClose()
            }}
        >
            <DialogContent
                showCloseButton={false}
                className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto overscroll-contain sm:max-w-2xl"
            >
                <form
                    onSubmit={submit}
                    noValidate
                    className="grid gap-5"
                >
                    <DialogHeader className="pr-10">
                        <DialogTitle>{interview ? t('editTitle') : t('addTitle')}</DialogTitle>
                        <DialogDescription>
                            {t('description', {
                                name: applicationName,
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={onClose}
                        aria-label={t('close')}
                        className="absolute top-4 right-4 pointer-coarse:size-11"
                    >
                        <XIcon aria-hidden="true" />
                    </Button>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field
                            id={`${id}-day`}
                            label={t('day')}
                            error={error('day')}
                        >
                            {props => (
                                <Input
                                    {...props}
                                    type="date"
                                    required
                                    value={draft.day}
                                    onChange={event => set('day', event.target.value)}
                                    className={CONTROL}
                                />
                            )}
                        </Field>
                        <Field
                            id={`${id}-time`}
                            label={t('time')}
                            error={error('time')}
                        >
                            {props => (
                                <Input
                                    {...props}
                                    type="time"
                                    value={draft.time}
                                    onChange={event => set('time', event.target.value)}
                                    className={CONTROL}
                                />
                            )}
                        </Field>
                        <Field
                            id={`${id}-endTime`}
                            label={t('endTime')}
                            error={error('endTime')}
                        >
                            {props => (
                                <Input
                                    {...props}
                                    type="time"
                                    value={draft.endTime}
                                    onChange={event => set('endTime', event.target.value)}
                                    className={CONTROL}
                                />
                            )}
                        </Field>
                        <p className="-mt-2 text-xs text-muted-foreground sm:col-span-3">{t('timeHelp')}</p>
                    </div>
                    <Field
                        id={`${id}-timeZone`}
                        label={t('timeZone')}
                        help={t('timeZoneHelp')}
                        error={tried && zoneBad ? t('timeZoneHelp') : null}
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
                                className={CONTROL}
                            />
                        )}
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                            id={`${id}-stage`}
                            label={t('stage')}
                        >
                            {props => (
                                <NativeSelect
                                    {...props}
                                    value={draft.stage}
                                    onChange={event => set('stage', event.target.value as InterviewStage)}
                                    className={SELECT}
                                >
                                    {STAGES.map(stage => (
                                        <NativeSelectOption
                                            key={stage}
                                            value={stage}
                                        >
                                            {stages(stage)}
                                        </NativeSelectOption>
                                    ))}
                                </NativeSelect>
                            )}
                        </Field>
                        <Field
                            id={`${id}-result`}
                            label={t('result')}
                        >
                            {props => (
                                <NativeSelect
                                    {...props}
                                    value={draft.result}
                                    onChange={event => set('result', event.target.value as InterviewResult | '')}
                                    className={SELECT}
                                >
                                    <NativeSelectOption value="">{results('none')}</NativeSelectOption>
                                    {RESULTS.map(result => (
                                        <NativeSelectOption
                                            key={result}
                                            value={result}
                                        >
                                            {results(result)}
                                        </NativeSelectOption>
                                    ))}
                                </NativeSelect>
                            )}
                        </Field>
                    </div>
                    {(
                        [
                            'issues',
                            'reason',
                            'next',
                        ] as const
                    ).map(key => (
                        <Field
                            key={key}
                            id={`${id}-${key}`}
                            label={t(key)}
                            help={t(`${key}Help`)}
                        >
                            {props => (
                                <Textarea
                                    {...props}
                                    rows={2}
                                    maxLength={20_000}
                                    value={draft[key]}
                                    onChange={event => set(key, event.target.value)}
                                    className="min-h-16 text-base md:text-sm"
                                />
                            )}
                        </Field>
                    ))}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onClose}
                            className="h-11"
                        >
                            {t('cancel')}
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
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
                            {interview ? t('save') : t('add')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
