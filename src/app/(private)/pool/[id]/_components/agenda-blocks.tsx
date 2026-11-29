'use client'

import { Button } from '@nick-lukashik/ui/button'
import { PlusIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { type ApplicationView, type Interview, type Task } from '@/lib/api/types'
import { nameOf } from '../../_components/agenda-bits'
import { InterviewDialog } from '../../_components/interview-dialog'
import { TaskDialog } from '../../_components/task-dialog'
import { usePersonDay } from '../../_components/use-person-day'
import { InterviewRow } from '../../interviews/_components/interviews-screen'
import { TaskRow } from '../../tasks/_components/tasks-screen'
import { Block } from './application-screen'

/** A dialog's target: a new one, or the one being edited. */
type Editing<T> = {
    item: T | null
} | null

/** The application's interviews, as the sheet «Собеседования» held them; added and edited here. */
export function InterviewsBlock({ view }: { view: ApplicationView }) {
    const t = useTranslations('agenda.interviews')
    const { timeZone, today } = usePersonDay()
    const [editing, setEditing] = useState<Editing<Interview>>(null)
    const { application } = view
    return (
        <Block
            id="interviews-title"
            title={t('block.title')}
        >
            {view.interviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('block.none')}</p>
            ) : (
                <ol
                    aria-labelledby="interviews-title"
                    className="grid border border-foreground"
                >
                    {view.interviews.map(interview => (
                        <InterviewRow
                            key={interview.id}
                            item={interview}
                            timeZone={timeZone}
                            showApplication={false}
                            onEdit={() =>
                                setEditing({
                                    item: interview,
                                })
                            }
                        />
                    ))}
                </ol>
            )}
            <div>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                        setEditing({
                            item: null,
                        })
                    }
                    className="h-11"
                >
                    <PlusIcon aria-hidden="true" />
                    {t('block.add')}
                </Button>
            </div>
            {editing && (
                <InterviewDialog
                    key={editing.item?.id ?? 'new'}
                    open
                    onClose={() => setEditing(null)}
                    applicationId={application.id}
                    applicationName={nameOf(application).full}
                    status={application.status}
                    interview={editing.item}
                    timeZone={timeZone}
                    today={today}
                />
            )}
        </Block>
    )
}

/** The mail tasks of the application (tests, forms, video interviews): added and edited here. */
export function TasksBlock({ view }: { view: ApplicationView }) {
    const t = useTranslations('agenda.tasks')
    const { today } = usePersonDay()
    const [editing, setEditing] = useState<Editing<Task>>(null)
    return (
        <Block
            id="tasks-title"
            title={t('block.title')}
        >
            {view.tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('block.none')}</p>
            ) : (
                <ul
                    aria-labelledby="tasks-title"
                    className="grid border border-foreground"
                >
                    {view.tasks.map(task => (
                        <TaskRow
                            key={task.id}
                            task={task}
                            today={today}
                            showApplication={false}
                            onEdit={() =>
                                setEditing({
                                    item: task,
                                })
                            }
                        />
                    ))}
                </ul>
            )}
            <div>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                        setEditing({
                            item: null,
                        })
                    }
                    className="h-11"
                >
                    <PlusIcon aria-hidden="true" />
                    {t('add')}
                </Button>
            </div>
            {editing && (
                <TaskDialog
                    key={editing.item?.id ?? 'new'}
                    open
                    onClose={() => setEditing(null)}
                    task={editing.item}
                    applicationId={view.application.id}
                    today={today}
                />
            )}
        </Block>
    )
}
