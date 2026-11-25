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
import { Textarea } from '@nick-lukashik/ui/textarea'
import { Loader2Icon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type FormEvent, useId, useState } from 'react'
import { type IntakeItem } from '@/lib/api/types'
import { shortLink, TEXT_MAX } from '@/lib/vacancies/intake'

/** The text of a vacancy whose page could not be read (the mock's "Needs text" card): parsing goes on from it. */
export function AttachTextDialog({
    item,
    onClose,
    onAttach,
    pending,
    problem,
}: {
    /** An intake item, or a raw item of the pool's "needs text" list: its link and why it could not be read. */
    item: Pick<IntakeItem, 'url' | 'reason'> | null
    onClose: () => void
    onAttach: (text: string) => void
    pending: boolean
    problem: string | null
}) {
    const t = useTranslations('vacancies.attach')
    const reasons = useTranslations('vacancies.reasons')
    const id = useId()
    const [text, setText] = useState('')
    const [empty, setEmpty] = useState(false)
    const submit = (event: FormEvent) => {
        event.preventDefault()
        if (text.trim() === '') {
            setEmpty(true)
            return
        }
        onAttach(text)
    }
    const reason = item?.reason
    return (
        <Dialog
            open={item !== null}
            onOpenChange={open => {
                if (!open) {
                    onClose()
                    setText('')
                    setEmpty(false)
                }
            }}
        >
            <DialogContent
                showCloseButton={false}
                className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto overscroll-contain sm:max-w-2xl"
            >
                <form
                    onSubmit={submit}
                    className="grid gap-5"
                >
                    <DialogHeader className="pr-10">
                        <p className="label text-warn">{t('label')}</p>
                        <DialogTitle>{t('title')}</DialogTitle>
                        <DialogDescription>
                            {item?.url
                                ? t('lead', {
                                      link: shortLink(item.url),
                                      reason:
                                          reason && reasons.has(reason as never)
                                              ? reasons(reason as never)
                                              : (reason ?? ''),
                                  })
                                : t('leadNoLink')}
                        </DialogDescription>
                    </DialogHeader>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={onClose}
                        aria-label={t('close')}
                        className="absolute top-4 right-4"
                    >
                        <XIcon aria-hidden="true" />
                    </Button>
                    <div className="grid gap-2">
                        <label
                            htmlFor={`${id}-text`}
                            className="label text-muted-foreground"
                        >
                            {t('field')}
                        </label>
                        <Textarea
                            id={`${id}-text`}
                            name="text"
                            value={text}
                            rows={12}
                            maxLength={TEXT_MAX}
                            aria-invalid={empty || problem ? true : undefined}
                            aria-describedby={`${id}-help`}
                            onChange={event => {
                                setText(event.target.value)
                                setEmpty(false)
                            }}
                            className="max-h-[45dvh] min-h-56 overflow-y-auto px-3.5 text-base leading-relaxed md:text-sm"
                        />
                        <p
                            id={`${id}-help`}
                            className="text-xs text-muted-foreground"
                        >
                            {empty ? <span className="text-destructive">{t('empty')}</span> : t('help')}
                        </p>
                        {problem && (
                            <p
                                role="alert"
                                className="text-xs text-destructive"
                            >
                                {problem}
                            </p>
                        )}
                    </div>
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
                            disabled={pending}
                            aria-busy={pending || undefined}
                            className="h-11 min-w-36"
                        >
                            {pending && (
                                <Loader2Icon
                                    aria-hidden="true"
                                    className="animate-spin motion-reduce:animate-none"
                                />
                            )}
                            {t('submit')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
