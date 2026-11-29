'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRightIcon, CheckIcon, Loader2Icon, RotateCwIcon } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useFormatter, useTranslations } from 'next-intl'
import { useRef } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { packMoving, poolApi, poolKeys, poolQueries } from '@/lib/api/pool'
import { type ApplicationView, type Pack, type PackContent } from '@/lib/api/types'
import { vacancyQueries } from '@/lib/api/vacancies'
import { cn } from '@/lib/utils'
import { StaleMark } from '../../_components/stale'
import { CopyButton } from './copy-button'
import { PackForm } from './pack-form'
import { PackTexts } from './pack-texts'

const STEPS = [
    'queued',
    'writing',
    'checking',
] as const

/** Which part of the pack is open lives in the address: `?pack=texts`. */
const PART_PARAM = 'pack'
type Part = 'form' | 'texts'

/**
 * The pack of the application: one place to apply from. Where to apply, the CV link, every
 * question of the form with Tailor's answer, and the texts (cover letter, e-mail, Telegram,
 * LinkedIn), each to copy and to edit. Made (or made again) on demand and followed until ready.
 */
export function PackBlock({ view }: { view: ApplicationView }) {
    const t = useTranslations('pool.pack')
    const format = useFormatter()
    const queryClient = useQueryClient()
    const { application, cv } = view
    const packs = useQuery({
        ...poolQueries.packs(browserApi, application.id),
        enabled: Boolean(application.vacancyId),
    })
    const latest = packs.data?.items[0] ?? null
    const ready = packs.data?.items.find(item => item.status === 'ready') ?? null
    const moving = packMoving(latest) ? latest : null
    const failed = latest?.status === 'failed' ? latest : null

    const make = useMutation({
        mutationKey: [
            ...poolKeys.packs(application.id),
            'make',
        ],
        mutationFn: () => poolApi.makePack(browserApi, application.id),
        onSuccess: () => {
            toast.success(t('started'))
            void queryClient.invalidateQueries({
                queryKey: poolKeys.packs(application.id),
            })
        },
        onError: error => toast.error(isApiError(error) && error.status === 409 ? t('noVacancy') : t('startFailed')),
    })

    const blocked = application.vacancyId ? null : t('noVacancy')
    return (
        <section
            aria-labelledby="pack-title"
            className="grid gap-5"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2
                            id="pack-title"
                            className="display text-3xl"
                        >
                            {t('title')}
                        </h2>
                        {view.stale?.materials && <StaleMark />}
                    </div>
                    <p className="text-sm text-soft">{t('lead')}</p>
                </div>
                <Button
                    type="button"
                    variant={ready ? 'outline' : 'default'}
                    size="sm"
                    disabled={Boolean(blocked) || Boolean(moving) || make.isPending}
                    aria-busy={make.isPending || undefined}
                    aria-describedby={blocked ? 'pack-blocked' : undefined}
                    onClick={() => make.mutate()}
                    className="h-11"
                >
                    {make.isPending || moving ? (
                        <Loader2Icon
                            aria-hidden="true"
                            className="animate-spin motion-reduce:animate-none"
                        />
                    ) : (
                        <RotateCwIcon aria-hidden="true" />
                    )}
                    {ready || failed ? t('again') : t('make')}
                </Button>
            </div>
            {blocked && (
                <p
                    id="pack-blocked"
                    className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground"
                >
                    {blocked}
                </p>
            )}
            {!blocked && !cv && (
                <p className="border border-warn px-4 py-3 text-sm text-soft">
                    {t('noCv')}{' '}
                    <a
                        href="#cv-title"
                        className="underline underline-offset-4 hover:text-foreground"
                    >
                        {t('jump.cv')}
                    </a>
                </p>
            )}

            <Progress pack={moving} />

            {failed && (
                <p
                    role="alert"
                    className="border border-destructive px-4 py-3 text-sm text-destructive"
                >
                    {t('failed', {
                        version: failed.version,
                        reason: failed.failureCode ?? '—',
                    })}
                </p>
            )}

            {!blocked && !ready && !moving && !failed && packs.isSuccess && (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">{t('none')}</p>
            )}

            {ready?.content && (
                <Ready
                    view={view}
                    pack={ready}
                    content={ready.content}
                    madeAt={format.dateTime(new Date(ready.finishedAt ?? ready.createdAt), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                    })}
                    editedAt={
                        ready.editedAt
                            ? format.dateTime(new Date(ready.editedAt), {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                              })
                            : null
                    }
                />
            )}
        </section>
    )
}

/** The steps of a pack on its way: queued, the model writing, the claim check. */
function Progress({ pack }: { pack: Pack | null }) {
    const t = useTranslations('pool.pack')
    const at = pack ? STEPS.indexOf(pack.status as (typeof STEPS)[number]) : -1
    return (
        <>
            <p
                role="status"
                className={at >= 0 ? 'flex items-center gap-2 text-sm text-info' : 'sr-only'}
            >
                {at >= 0 && (
                    <Loader2Icon
                        aria-hidden="true"
                        className="size-4 animate-spin motion-reduce:animate-none"
                    />
                )}
                {pack && at >= 0
                    ? t('moving', {
                          version: pack.version,
                          step: t(`steps.${STEPS[at] ?? 'queued'}`),
                      })
                    : ''}
            </p>
            {pack && at >= 0 && (
                <ol className="grid gap-2 sm:grid-cols-3">
                    {STEPS.map((step, index) => (
                        <li
                            key={step}
                            aria-current={index === at ? 'step' : undefined}
                            className={cn(
                                'grid gap-1 border px-4 py-3',
                                index < at && 'border-line text-muted-foreground',
                                index === at && 'border-foreground',
                                index > at && 'border-dashed border-line text-muted-foreground',
                            )}
                        >
                            <span className="flex items-center gap-2 text-sm font-bold">
                                {index < at && (
                                    <CheckIcon
                                        aria-hidden="true"
                                        className="size-4 text-ok"
                                    />
                                )}
                                {t(`steps.${step}`)}
                            </span>
                            <span className="text-xs">{t(`steps.${step}Note`)}</span>
                        </li>
                    ))}
                </ol>
            )}
        </>
    )
}

function Ready({
    view,
    pack,
    content,
    madeAt,
    editedAt,
}: {
    view: ApplicationView
    pack: Pack
    content: PackContent
    madeAt: string
    editedAt: string | null
}) {
    const t = useTranslations('pool.pack')
    const params = useSearchParams()
    const part: Part = params.get(PART_PARAM) === 'texts' ? 'texts' : 'form'
    const tabs = useRef<HTMLDivElement>(null)
    const choose = (next: Part) => {
        const url = new URL(window.location.href)
        if (next === 'form') url.searchParams.delete(PART_PARAM)
        else url.searchParams.set(PART_PARAM, next)
        // Next keeps `useSearchParams` in step with the history API.
        window.history.replaceState(null, '', url)
    }
    const goToTexts = () => {
        choose('texts')
        tabs.current?.scrollIntoView({
            block: 'start',
        })
        tabs.current?.querySelector<HTMLAnchorElement>('a[data-part="texts"]')?.focus()
    }
    const { application } = view
    const vacancy = useQuery({
        ...vacancyQueries.card(browserApi, application.vacancyId ?? ''),
        enabled: Boolean(application.vacancyId),
    })
    const email = vacancy.data?.document.applyChannels.find(channel => channel.kind === 'email')?.value ?? null
    const check = pack.check
    return (
        <div className="grid gap-5">
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>
                    {t('meta', {
                        version: pack.version,
                        made: madeAt,
                    })}
                </span>
                {editedAt && (
                    <span>
                        ·{' '}
                        {t('editedAt', {
                            at: editedAt,
                        })}
                    </span>
                )}
                <Badge variant="outline">
                    {t('language', {
                        language: t(`languages.${content.language}`),
                    })}
                </Badge>
            </p>

            <div className="grid gap-4 border border-foreground p-4 md:grid-cols-2 [&>*]:min-w-0">
                <Where view={view} />
                <div className="grid content-start gap-2">
                    <h3 className="label text-muted-foreground">{t('cvLink')}</h3>
                    {content.cvUrl ? (
                        <>
                            <div className="flex items-start gap-2">
                                <a
                                    href={content.cvUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    translate="no"
                                    className="min-w-0 flex-1 text-sm break-all underline underline-offset-4 hover:text-muted-foreground"
                                >
                                    {content.cvUrl}
                                    <span className="sr-only"> {t('newTab')}</span>
                                </a>
                                <CopyButton
                                    text={content.cvUrl}
                                    label={t('copyCvLink')}
                                    variant="outline"
                                />
                            </div>
                            <p className="text-xs text-muted-foreground">{t('cvLinkNote')}</p>
                        </>
                    ) : (
                        <p className="text-sm text-muted-foreground">{t('cvLinkNone')}</p>
                    )}
                </div>
            </div>

            {check && (
                <div className="grid gap-1 text-sm">
                    <p className="text-muted-foreground">
                        {t('check', {
                            checked: check.checked,
                            flagged: check.flagged.length,
                        })}
                    </p>
                    {check.flagged.length > 0 && (
                        <ul className="grid gap-1">
                            {check.flagged.map(item => (
                                <li
                                    key={item.target}
                                    className="border-l-2 border-warn pl-3 text-xs text-soft"
                                >
                                    <span className="font-bold text-foreground">
                                        {targetName(item.target, content, t)}
                                    </span>
                                    {': '}
                                    {item.problems.join('; ')} · {t(`outcomes.${item.outcome}`)}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
            {content.warnings.length > 0 && (
                <div
                    role="alert"
                    className="grid gap-1 border border-warn bg-warn-soft px-4 py-3 text-sm"
                >
                    <p className="font-bold">{t('warnings')}</p>
                    <ul className="grid gap-1">
                        {content.warnings.map(warning => (
                            <li key={warning.target}>
                                <span className="font-bold">{targetName(warning.target, content, t)}</span>
                                {': '}
                                {warning.problems.join('; ')}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <div
                ref={tabs}
                className="grid scroll-mt-24 gap-4"
            >
                <nav aria-label={t('tabs.label')}>
                    <ul className="flex flex-wrap">
                        {(
                            [
                                'form',
                                'texts',
                            ] as const
                        ).map(value => (
                            <li
                                key={value}
                                className="not-first:-ml-px"
                            >
                                <a
                                    href={value === 'form' ? '?' : `?${PART_PARAM}=${value}`}
                                    data-part={value}
                                    aria-current={part === value ? 'true' : undefined}
                                    onClick={event => {
                                        if (
                                            event.button !== 0
                                            || event.metaKey
                                            || event.ctrlKey
                                            || event.shiftKey
                                            || event.altKey
                                        )
                                            return
                                        event.preventDefault()
                                        choose(value)
                                    }}
                                    className={cn(
                                        'flex h-11 items-center border px-4 text-xs font-bold tracking-[0.1em] uppercase outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                                        part === value
                                            ? 'border-foreground bg-foreground text-background'
                                            : 'border-line text-muted-foreground hover:border-foreground hover:text-foreground',
                                    )}
                                >
                                    {value === 'form'
                                        ? t('tabs.form', {
                                              count: content.answers.length,
                                          })
                                        : t('tabs.texts')}
                                </a>
                            </li>
                        ))}
                    </ul>
                </nav>
                {part === 'form' ? (
                    <PackForm
                        applicationId={application.id}
                        pack={pack}
                        answers={content.answers}
                        cv={view.cv}
                        onTexts={goToTexts}
                    />
                ) : (
                    <PackTexts
                        applicationId={application.id}
                        pack={pack}
                        content={content}
                        email={email}
                    />
                )}
            </div>
        </div>
    )
}

/** A target of the check or a warning (`answer:<key>`, `coverLetter`) by its name on the screen. */
function targetName(target: string, content: PackContent, t: ReturnType<typeof useTranslations<'pool.pack'>>) {
    if (target.startsWith('answer:'))
        return content.answers.find(answer => `answer:${answer.key}` === target)?.label ?? target
    const kinds: Record<string, string> = {
        coverLetter: t('texts.coverLetter'),
        emailSubject: `${t('texts.email')}, ${t('texts.emailSubject')}`,
        emailBody: `${t('texts.email')}, ${t('texts.emailBody')}`,
        telegram: t('texts.telegram'),
        linkedin: t('texts.linkedin'),
    }
    return kinds[target] ?? target
}

/** Where to apply: the form Tailor read, and the channels the posting names. */
function Where({ view }: { view: ApplicationView }) {
    const t = useTranslations('pool.pack')
    const vacancyId = view.application.vacancyId
    const vacancy = useQuery({
        ...vacancyQueries.card(browserApi, vacancyId ?? ''),
        enabled: Boolean(vacancyId),
    })
    const form = vacancy.data?.applyForm ?? null
    // The form Tailor read stands first; a "form" channel then says the same.
    const channels = (vacancy.data?.document.applyChannels ?? []).filter(
        channel => !(channel.kind === 'form' && form?.url),
    )
    const href = (kind: string, value: string) => {
        if (/^https?:\/\//.test(value)) return value
        if (kind === 'email' && /^[^@\s]+@[^@\s]+$/.test(value)) return `mailto:${value}`
        if (kind === 'telegram' && /^@?\w{5,}$/.test(value)) return `https://t.me/${value.replace(/^@/, '')}`
        return null
    }
    return (
        <div className="grid content-start gap-2">
            <h3 className="label text-muted-foreground">{t('where')}</h3>
            {vacancy.isPending ? (
                <Loader2Icon
                    aria-hidden="true"
                    className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none"
                />
            ) : !form?.url && channels.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('whereNone')}</p>
            ) : (
                <ul className="grid gap-2 text-sm">
                    {form?.url && (
                        <li>
                            <Button
                                asChild
                                size="sm"
                                // A long label wraps on a phone instead of widening the page.
                                className="h-auto min-h-11 py-2 text-left whitespace-normal"
                            >
                                <a
                                    href={form.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    {t('openForm', {
                                        source: form.source,
                                    })}
                                    <ArrowUpRightIcon aria-hidden="true" />
                                    <span className="sr-only">{t('newTab')}</span>
                                </a>
                            </Button>
                        </li>
                    )}
                    {channels.map(channel => {
                        const link = href(channel.kind, channel.value)
                        return (
                            <li
                                key={`${channel.kind}-${channel.value}`}
                                className="grid gap-0.5"
                            >
                                <span className="label text-[0.625rem] text-muted-foreground">
                                    {t(`channels.${channel.kind}`)}
                                </span>
                                {link ? (
                                    <a
                                        href={link}
                                        target={link.startsWith('mailto:') ? undefined : '_blank'}
                                        rel="noopener noreferrer"
                                        translate="no"
                                        className="break-all underline underline-offset-4 hover:text-muted-foreground"
                                    >
                                        {channel.value}
                                    </a>
                                ) : (
                                    <span
                                        translate="no"
                                        className="break-all"
                                    >
                                        {channel.value}
                                    </span>
                                )}
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}
