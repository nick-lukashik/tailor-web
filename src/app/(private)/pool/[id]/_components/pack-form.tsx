'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { useMutation } from '@tanstack/react-query'
import { ArrowRightIcon, BookmarkPlusIcon, DownloadIcon, Loader2Icon } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { coverLetterUrl, cvFileUrl, poolApi } from '@/lib/api/pool'
import { type Cv, type Pack, type PackAnswer } from '@/lib/api/types'
import {
    type AnswerNeed,
    answerNeed,
    BANK_CLASSES,
    type BankClass,
    type FactKind,
    formAsText,
    profileFieldHref,
} from '@/lib/pack/pack'
import { cn } from '@/lib/utils'
import { CopyButton } from './copy-button'
import { EditableText, usePackEdit } from './pack-edit'

const factKey = (fact: FactKind) => fact.replace('.', '_') as 'salary'
const classKey = (kind: BankClass) => kind.replace('.', '_') as 'source'

/**
 * Every question of the apply form in the form's order, with Tailor's answer and where it came from:
 * copy each (or all at once), edit in place, keep an edited one in the answers bank. What the person
 * must give (consent, EEO, an address, a fact the profile lacks) says so, with a link to the profile
 * field to fill.
 */
export function PackForm({
    applicationId,
    pack,
    answers,
    cv,
    onTexts,
}: {
    applicationId: string
    pack: Pack
    answers: PackAnswer[]
    cv: Cv | null
    onTexts: () => void
}) {
    const t = useTranslations('pool.pack')
    const edit = usePackEdit(applicationId, pack.id)
    if (answers.length === 0) return <p className="text-sm text-muted-foreground">{t('form.none')}</p>
    const needs = answers.map(answerNeed)
    const yours = needs.filter(need => need && need.kind !== 'file').length
    const answered = answers.filter(answer => answer.answer.trim() !== '').length
    const facts = [
        ...new Map(
            needs
                .filter(
                    (
                        need,
                    ): need is Extract<
                        AnswerNeed,
                        {
                            kind: 'fact'
                        }
                    > => need?.kind === 'fact',
                )
                .map(need => [
                    need.fact,
                    need,
                ]),
        ).values(),
    ]
    return (
        <div className="grid gap-4">
            {facts.length > 0 && (
                <div className="grid gap-2 border border-warn bg-warn-soft px-4 py-3 text-sm">
                    <p className="font-bold">
                        {t('form.missingTitle', {
                            count: facts.length,
                        })}
                    </p>
                    <p className="text-soft">
                        {t('form.missingNote', {
                            count: facts.length,
                        })}
                    </p>
                    <ul className="flex flex-wrap gap-2">
                        {facts.map(need => (
                            <li key={need.fact}>
                                <Button
                                    asChild
                                    variant="outline"
                                    size="sm"
                                    className="h-auto min-h-11 py-2 text-left whitespace-normal md:min-h-9"
                                >
                                    <Link href={profileFieldHref(need.field) as '/profile'}>
                                        {t('form.addFact', {
                                            fact: t(`facts.${factKey(need.fact)}`),
                                        })}
                                        <ArrowRightIcon aria-hidden="true" />
                                    </Link>
                                </Button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    {t('form.counts', {
                        answered,
                        total: answers.length,
                        yours,
                    })}
                </p>
                <CopyButton
                    text={formAsText(answers)}
                    label={t('form.copyAllLabel')}
                    variant="outline"
                >
                    {t('form.copyAll')}
                </CopyButton>
            </div>
            <ol
                aria-label={t('form.listLabel')}
                className="grid border border-foreground"
            >
                {answers.map((answer, index) => (
                    <Answer
                        key={answer.key}
                        applicationId={applicationId}
                        pack={pack}
                        answer={answer}
                        need={needs[index] ?? null}
                        cv={cv}
                        saving={
                            edit.isPending && edit.variables?.kind === 'answer' && edit.variables.key === answer.key
                        }
                        onSave={text =>
                            edit.mutateAsync({
                                kind: 'answer',
                                key: answer.key,
                                text,
                            })
                        }
                        onTexts={onTexts}
                    />
                ))}
            </ol>
        </div>
    )
}

function Answer({
    applicationId,
    pack,
    answer,
    need,
    cv,
    saving,
    onSave,
    onTexts,
}: {
    applicationId: string
    pack: Pack
    answer: PackAnswer
    need: AnswerNeed
    cv: Cv | null
    saving: boolean
    onSave: (text: string) => Promise<unknown>
    onTexts: () => void
}) {
    const t = useTranslations('pool.pack')
    const yourself = need?.kind === 'yourself' || need?.kind === 'fact'
    const source = need?.kind === 'yourself' ? 'yourself' : answer.source
    const badge =
        source === 'yourself' || source === 'missing'
            ? 'warn'
            : source === 'generated'
              ? 'info'
              : source === 'file'
                ? 'outline'
                : 'ok'
    return (
        <li className={cn('grid gap-2 border-t border-line px-4 py-3 first:border-t-0', yourself && 'bg-warn-soft')}>
            <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 flex-1 text-sm font-bold">
                    <span>{answer.label}</span>
                    {answer.required && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">· {t('form.required')}</span>
                    )}
                </p>
                <Badge variant={badge}>{t(`sources.${source}`)}</Badge>
            </div>
            {answer.options && answer.options.length > 0 && answer.type !== 'boolean' && (
                <p className="text-xs text-muted-foreground">
                    {t('form.options', {
                        options: answer.options.slice(0, 6).join(' / ') + (answer.options.length > 6 ? ' / …' : ''),
                    })}
                </p>
            )}
            {need?.kind === 'file' ? (
                <FileNeed
                    which={need.which}
                    applicationId={applicationId}
                    packId={pack.id}
                    cv={cv}
                    onTexts={onTexts}
                />
            ) : (
                <EditableText
                    value={need?.kind === 'yourself' && need.why === 'eeo' && !answer.edited ? '' : answer.answer}
                    edited={answer.edited}
                    name={answer.label}
                    saving={saving}
                    onSave={onSave}
                    multiline={answer.type === 'textarea'}
                    placeholder={
                        need?.kind === 'yourself' || need?.kind === 'fact' ? (
                            <Need
                                need={need}
                                answer={answer}
                            />
                        ) : undefined
                    }
                >
                    {answer.edited && answer.answer.trim() !== '' && (
                        <Keep
                            // A new text is a new answer to keep.
                            key={answer.answer}
                            applicationId={applicationId}
                            pack={pack}
                            answer={answer}
                        />
                    )}
                </EditableText>
            )}
        </li>
    )
}

/** What the person does about a question Tailor leaves to them. */
function Need({ need, answer }: { need: AnswerNeed; answer: PackAnswer }) {
    const t = useTranslations('pool.pack')
    if (need?.kind === 'yourself')
        return (
            <p className="text-sm text-soft">
                {need.why === 'eeo'
                    ? t('yourself.eeo', {
                          answer: answer.answer || '—',
                      })
                    : t(`yourself.${need.why}`)}
            </p>
        )
    if (need?.kind === 'fact')
        return (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft">
                {t('fact', {
                    fact: t(`facts.${factKey(need.fact)}`),
                })}
                <Link
                    href={profileFieldHref(need.field) as '/profile'}
                    className="underline underline-offset-4 hover:text-foreground"
                >
                    {t('form.addFact', {
                        fact: t(`facts.${factKey(need.fact)}`),
                    })}
                </Link>
            </p>
        )
    return null
}

function FileNeed({
    which,
    applicationId,
    packId,
    cv,
    onTexts,
}: {
    which: 'cv' | 'letter' | 'other'
    applicationId: string
    packId: string
    cv: Cv | null
    onTexts: () => void
}) {
    const t = useTranslations('pool.pack')
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-soft">
            <span>{t(`files.${which}`)}</span>
            {which === 'cv' && cv?.file && (
                <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-11 md:h-9"
                >
                    <a
                        href={cvFileUrl(applicationId, cv.id)}
                        download={cv.file.name}
                    >
                        <DownloadIcon aria-hidden="true" />
                        {t('files.downloadCv')}
                    </a>
                </Button>
            )}
            {which === 'letter' && (
                <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-11 md:h-9"
                >
                    <a
                        href={coverLetterUrl(applicationId, packId)}
                        download
                    >
                        <DownloadIcon aria-hidden="true" />
                        {t('files.downloadLetter')}
                    </a>
                </Button>
            )}
            {which === 'letter' && (
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onTexts}
                    className="h-11 md:h-9"
                >
                    {t('files.toTexts')}
                    <ArrowRightIcon aria-hidden="true" />
                </Button>
            )}
        </div>
    )
}

/** Keeps an edited answer in the profile's answers bank, under its kind of question (asked when Tailor knows none). */
function Keep({ applicationId, pack, answer }: { applicationId: string; pack: Pack; answer: PackAnswer }) {
    const t = useTranslations('pool.pack')
    const id = useId()
    const known = answer.questionClass && answer.questionClass !== 'eeo' ? answer.questionClass : null
    const [kind, setKind] = useState<string>('')
    const keep = useMutation({
        mutationFn: () =>
            poolApi.keepAnswer(
                browserApi,
                applicationId,
                pack.id,
                answer.key,
                known
                    ? {}
                    : {
                          questionClass: kind,
                      },
            ),
        onSuccess: saved =>
            toast.success(
                t('kept', {
                    version: saved.version,
                }),
                {
                    description: t('keepNote'),
                },
            ),
        onError: error => toast.error(isApiError(error) && error.status === 400 ? t('keepNeedsKind') : t('keepFailed')),
    })
    // Kept: the answer is in the bank now; editing it again offers to keep the new text.
    if (keep.isSuccess) return <Badge variant="ok">{t('keptBadge')}</Badge>
    return (
        <span className="flex flex-wrap items-end gap-2">
            {!known && (
                <span className="grid gap-1">
                    <label
                        htmlFor={`${id}-kind`}
                        className="label text-[0.625rem] text-muted-foreground"
                    >
                        {t('keepKind')}
                    </label>
                    <NativeSelect
                        id={`${id}-kind`}
                        value={kind}
                        onChange={event => setKind(event.target.value)}
                        className="w-52 [&_select]:h-11 [&_select]:text-base md:[&_select]:h-9 md:[&_select]:text-sm"
                    >
                        <NativeSelectOption value="">{t('keepKindPick')}</NativeSelectOption>
                        {BANK_CLASSES.map(value => (
                            <NativeSelectOption
                                key={value}
                                value={value}
                            >
                                {t(`classes.${classKey(value)}`)}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                </span>
            )}
            <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={keep.isPending}
                aria-busy={keep.isPending || undefined}
                onClick={() => {
                    // Not off without a kind: the click says what is missing and goes to it.
                    if (!known && !kind) {
                        toast.error(t('keepNeedsKind'))
                        document.getElementById(`${id}-kind`)?.focus()
                        return
                    }
                    keep.mutate()
                }}
                aria-label={t('keepFor', {
                    what: answer.label,
                })}
                className="h-11 md:h-9"
            >
                {keep.isPending ? (
                    <Loader2Icon
                        aria-hidden="true"
                        className="animate-spin motion-reduce:animate-none"
                    />
                ) : (
                    <BookmarkPlusIcon aria-hidden="true" />
                )}
                {t('keep')}
            </Button>
        </span>
    )
}
