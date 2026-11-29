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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type FormEvent, useId, useState } from 'react'
import { toast } from 'sonner'
import { agendaApi } from '@/lib/api/agenda'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolKeys, poolQueries } from '@/lib/api/pool'
import { type Task, type TaskKind, type TaskStatus } from '@/lib/api/types'
import { nameOf } from './agenda-bits'
import { CONTROL, Field, SELECT } from './form-bits'

const KINDS: TaskKind[] = [
    'test',
    'video_interview',
    'ai_interview',
    'form',
    'homework',
    'live_process',
    'caution',
    'other',
]
const STATUSES: TaskStatus[] = [
    'todo',
    'done',
    'skipped',
]
/** Applications a mail task can belong to: those that got as far as applied. */
const APPLIED = new Set([
    'applied',
    'hr',
    'tech',
    'final',
    'offer',
    'rejected',
    'ghosted',
])

type Draft = {
    ask: string
    todo: string
    kind: TaskKind
    status: TaskStatus
    applicationId: string
    company: string
    receivedOn: string
    dueOn: string
    link: string
}

/**
 * A task from mail, every field of the sheet «Почта: тесты и интервью»: what they ask, what to do,
 * the kind, the status, its application (or the company on its own), when it came, when it is due,
 * the link to the mail. On an application's page the application is fixed.
 */
export function TaskDialog({
    open,
    onClose,
    task,
    applicationId,
    today,
}: {
    open: boolean
    onClose: () => void
    task: Task | null
    /** Fixed when the dialog opens from an application's page. */
    applicationId?: string
    today: string
}) {
    const t = useTranslations('agenda.tasks.form')
    const kinds = useTranslations('agenda.kinds')
    const statuses = useTranslations('agenda.taskStatuses')
    const id = useId()
    const queryClient = useQueryClient()
    const pool = useQuery({
        ...poolQueries.entire(browserApi),
        enabled: open && !applicationId,
    })
    const [draft, setDraft] = useState<Draft>(() => ({
        ask: task?.ask ?? '',
        todo: task?.todo ?? '',
        kind: task?.kind ?? 'test',
        status: task?.status ?? 'todo',
        applicationId: applicationId ?? task?.applicationId ?? '',
        company: task?.company ?? '',
        receivedOn: task?.receivedOn ?? today,
        dueOn: task?.dueOn ?? '',
        link: task?.link ?? '',
    }))
    const [tried, setTried] = useState(false)
    const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
        setDraft(previous => ({
            ...previous,
            [key]: value,
        }))
    const askBad = draft.ask.trim() === ''
    const linkBad = draft.link.trim() !== '' && !/^https?:\/\/\S+$/.test(draft.link.trim())
    const save = useMutation({
        mutationFn: () => {
            const body = {
                ask: draft.ask.trim(),
                todo: draft.todo.trim(),
                kind: draft.kind,
                status: draft.status,
                applicationId: draft.applicationId || null,
                company: draft.applicationId ? null : draft.company.trim() || null,
                receivedOn: draft.receivedOn || null,
                dueOn: draft.dueOn || null,
                link: draft.link.trim() || null,
            }
            return task
                ? agendaApi.updateTask(browserApi, task.id, {
                      ...body,
                      baseRevision: task.revision,
                  })
                : agendaApi.addTask(browserApi, body)
        },
        onSuccess: () => {
            toast.success(t('saved'))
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
        if (askBad || linkBad) {
            document.getElementById(`${id}-${askBad ? 'ask' : 'link'}`)?.focus()
            return
        }
        save.mutate()
    }
    const applied = (pool.data?.items ?? [])
        .filter(row => APPLIED.has(row.status))
        .map(row => ({
            id: row.id,
            name: nameOf(row).full,
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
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
                        <DialogTitle>{task ? t('editTitle') : t('addTitle')}</DialogTitle>
                        <DialogDescription>{t('description')}</DialogDescription>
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
                    <Field
                        id={`${id}-ask`}
                        label={t('ask')}
                        help={t('askHelp')}
                        error={tried && askBad ? t('askRequired') : null}
                    >
                        {props => (
                            <Input
                                {...props}
                                required
                                maxLength={2000}
                                value={draft.ask}
                                onChange={event => set('ask', event.target.value)}
                                onBlur={event => set('ask', event.target.value.trim())}
                                className={CONTROL}
                            />
                        )}
                    </Field>
                    <Field
                        id={`${id}-todo`}
                        label={t('todo')}
                    >
                        {props => (
                            <Textarea
                                {...props}
                                rows={3}
                                maxLength={20_000}
                                value={draft.todo}
                                onChange={event => set('todo', event.target.value)}
                                className="min-h-20 text-base md:text-sm"
                            />
                        )}
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                            id={`${id}-kind`}
                            label={t('kind')}
                        >
                            {props => (
                                <NativeSelect
                                    {...props}
                                    value={draft.kind}
                                    onChange={event => set('kind', event.target.value as TaskKind)}
                                    className={SELECT}
                                >
                                    {KINDS.map(kind => (
                                        <NativeSelectOption
                                            key={kind}
                                            value={kind}
                                        >
                                            {kinds(kind)}
                                        </NativeSelectOption>
                                    ))}
                                </NativeSelect>
                            )}
                        </Field>
                        <Field
                            id={`${id}-status`}
                            label={t('status')}
                        >
                            {props => (
                                <NativeSelect
                                    {...props}
                                    value={draft.status}
                                    onChange={event => set('status', event.target.value as TaskStatus)}
                                    className={SELECT}
                                >
                                    {STATUSES.map(status => (
                                        <NativeSelectOption
                                            key={status}
                                            value={status}
                                        >
                                            {statuses(status)}
                                        </NativeSelectOption>
                                    ))}
                                </NativeSelect>
                            )}
                        </Field>
                    </div>
                    {!applicationId && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                id={`${id}-application`}
                                label={t('application')}
                            >
                                {props => (
                                    <NativeSelect
                                        {...props}
                                        value={draft.applicationId}
                                        onChange={event => set('applicationId', event.target.value)}
                                        className={SELECT}
                                    >
                                        <NativeSelectOption value="">{t('applicationNone')}</NativeSelectOption>
                                        {applied.map(option => (
                                            <NativeSelectOption
                                                key={option.id}
                                                value={option.id}
                                            >
                                                {option.name}
                                            </NativeSelectOption>
                                        ))}
                                    </NativeSelect>
                                )}
                            </Field>
                            {!draft.applicationId && (
                                <Field
                                    id={`${id}-company`}
                                    label={t('company')}
                                    help={t('companyHelp')}
                                >
                                    {props => (
                                        <Input
                                            {...props}
                                            maxLength={300}
                                            autoComplete="organization"
                                            value={draft.company}
                                            onChange={event => set('company', event.target.value)}
                                            onBlur={event => set('company', event.target.value.trim())}
                                            className={CONTROL}
                                        />
                                    )}
                                </Field>
                            )}
                        </div>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                            id={`${id}-received`}
                            label={t('receivedOn')}
                        >
                            {props => (
                                <Input
                                    {...props}
                                    type="date"
                                    value={draft.receivedOn}
                                    onChange={event => set('receivedOn', event.target.value)}
                                    className={CONTROL}
                                />
                            )}
                        </Field>
                        <Field
                            id={`${id}-due`}
                            label={t('dueOn')}
                        >
                            {props => (
                                <Input
                                    {...props}
                                    type="date"
                                    value={draft.dueOn}
                                    onChange={event => set('dueOn', event.target.value)}
                                    className={CONTROL}
                                />
                            )}
                        </Field>
                    </div>
                    <Field
                        id={`${id}-link`}
                        label={t('link')}
                        help={t('linkHelp')}
                        error={tried && linkBad ? t('linkInvalid') : null}
                    >
                        {props => (
                            <Input
                                {...props}
                                type="url"
                                inputMode="url"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder="https://mail.example.com/…"
                                value={draft.link}
                                onChange={event => set('link', event.target.value)}
                                onBlur={event => set('link', event.target.value.trim())}
                                className={CONTROL}
                            />
                        )}
                    </Field>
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
                            {task ? t('save') : t('add')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
