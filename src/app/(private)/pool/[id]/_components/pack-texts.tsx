'use client'

import { Button } from '@nick-lukashik/ui/button'
import { DownloadIcon, MailIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { coverLetterUrl } from '@/lib/api/pool'
import { type Pack, type PackContent, type PackTextKind } from '@/lib/api/types'
import { lengthOf, mailtoOf, TEXT_LIMITS } from '@/lib/pack/pack'
import { cn } from '@/lib/utils'
import { EditableText, usePackEdit } from './pack-edit'

/**
 * The texts of the pack, each with copy, edit and its length: the cover letter, the e-mail (subject
 * and text, opened in the mail app with a `mailto:` link), the Telegram and the LinkedIn messages
 * against their channels' limits.
 */
export function PackTexts({
    applicationId,
    pack,
    content,
    email,
}: {
    applicationId: string
    pack: Pack
    content: PackContent
    /** The posting's e-mail address, if it names one. */
    email: string | null
}) {
    const t = useTranslations('pool.pack')
    const edit = usePackEdit(applicationId, pack.id)
    const { texts } = content
    const saving = (kind: PackTextKind) => edit.isPending && edit.variables?.kind === kind
    const save = (kind: Exclude<PackTextKind, never>) => (text: string) =>
        edit.mutateAsync({
            kind,
            text,
        })
    const text = (kind: PackTextKind, name: string, multiline = true) => (
        <EditableText
            value={texts[kind].text}
            edited={texts[kind].edited}
            name={name}
            saving={saving(kind)}
            onSave={save(kind)}
            multiline={multiline}
        />
    )
    return (
        <div className="grid gap-4">
            <Card
                title={t('texts.coverLetter')}
                note={t('texts.coverLetterNote')}
                count={t('texts.characters', {
                    count: [
                        ...texts.coverLetter.text,
                    ].length,
                })}
                action={
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-11"
                    >
                        <a
                            href={coverLetterUrl(applicationId, pack.id)}
                            download
                            aria-label={t('texts.letterPdfFor')}
                        >
                            <DownloadIcon aria-hidden="true" />
                            {t('texts.letterPdf')}
                        </a>
                    </Button>
                }
            >
                {text('coverLetter', t('texts.coverLetter'))}
            </Card>
            <Card
                title={t('texts.email')}
                count={t('texts.characters', {
                    count: [
                        ...texts.emailBody.text,
                    ].length,
                })}
                action={
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-11"
                    >
                        <a
                            href={mailtoOf(texts, email)}
                            aria-label={
                                email
                                    ? t('texts.openMailTo', {
                                          to: email,
                                      })
                                    : undefined
                            }
                        >
                            <MailIcon aria-hidden="true" />
                            {t('texts.openMail')}
                        </a>
                    </Button>
                }
            >
                <div className="grid gap-1">
                    <h4 className="label text-[0.625rem] text-muted-foreground">{t('texts.emailSubject')}</h4>
                    {text('emailSubject', `${t('texts.email')}, ${t('texts.emailSubject')}`, false)}
                </div>
                <div className="grid gap-1">
                    <h4 className="label text-[0.625rem] text-muted-foreground">{t('texts.emailBody')}</h4>
                    {text('emailBody', `${t('texts.email')}, ${t('texts.emailBody')}`)}
                </div>
            </Card>
            {(
                [
                    'telegram',
                    'linkedin',
                ] as const
            ).map(kind => {
                const length = lengthOf(kind, texts[kind].text, content.cvUrl)
                const limit = TEXT_LIMITS[kind]
                return (
                    <Card
                        key={kind}
                        title={t(`texts.${kind}`)}
                        note={t(kind === 'telegram' ? 'texts.telegramNote' : 'texts.linkedinNote')}
                        count={t(kind === 'telegram' ? 'texts.limitTelegram' : 'texts.limit', {
                            count: length,
                            limit,
                        })}
                        over={
                            length > limit
                                ? t('texts.over', {
                                      count: length - limit,
                                  })
                                : null
                        }
                    >
                        {text(kind, t(`texts.${kind}`))}
                    </Card>
                )
            })}
        </div>
    )
}

function Card({
    title,
    note,
    count,
    over,
    action,
    children,
}: {
    title: string
    note?: string
    count: string
    over?: string | null
    action?: React.ReactNode
    children: React.ReactNode
}) {
    return (
        <section className="grid gap-3 border border-foreground px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="grid gap-0.5">
                    <h3 className="text-sm font-bold">{title}</h3>
                    {note && <p className="text-xs text-muted-foreground">{note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <span className={cn('label text-[0.625rem]', over ? 'text-destructive' : 'text-muted-foreground')}>
                        {count}
                    </span>
                    {action}
                </div>
            </div>
            {over && (
                <p
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {over}
                </p>
            )}
            {children}
        </section>
    )
}
