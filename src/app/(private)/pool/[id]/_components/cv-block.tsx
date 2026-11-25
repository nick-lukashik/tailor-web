'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { NativeSelect, NativeSelectOption } from '@nick-lukashik/ui/native-select'
import { Textarea } from '@nick-lukashik/ui/textarea'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRightIcon, CheckIcon, CopyIcon, DownloadIcon, Loader2Icon, RotateCwIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { cvFileUrl, cvMoving, poolApi, poolKeys, poolQueries } from '@/lib/api/pool'
import { type ApplicationView, type Cv } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { useProfileNames } from './profile-names'

const STEPS = [
    'queued',
    'composing',
    'rendering',
] as const

/** The failure codes the generator names; anything else is shown as it came. */
const KNOWN_FAILURES = [
    'match_missing',
    'fit_failed',
    'tex_timeout',
    'tex_unavailable',
    'llm_incomplete',
    'llm_failed',
    'profile_changed',
] as const

/**
 * The tailored CV of the application: make it (or make it again), follow it until it is ready
 * or failed, look at the newest one, copy its public link, download it, and see every version
 * with what it was made from; two versions can be compared by their plans.
 */
export function CvBlock({ view }: { view: ApplicationView }) {
    const t = useTranslations('pool.cv')
    const queryClient = useQueryClient()
    const { application, cv, cvUnderWay, match } = view
    const versions = useQuery({
        ...poolQueries.cvs(browserApi, application.id),
        enabled: Boolean(application.vacancyId),
    })
    const latest = versions.data?.items[0] ?? null
    const lastFailed = !cvUnderWay && latest?.status === 'failed' ? latest : null
    const [shownId, setShownId] = useState<string | null>(null)
    const shown = versions.data?.items.find(item => item.id === shownId && item.status === 'ready') ?? cv

    const generate = useMutation({
        mutationKey: [
            ...poolKeys.application(application.id),
            'cv',
        ],
        mutationFn: () => poolApi.generateCv(browserApi, application.id),
        onSuccess: () => {
            setShownId(null)
            toast.success(t('started'))
            void queryClient.invalidateQueries({
                queryKey: poolKeys.application(application.id),
            })
        },
        onError: error => {
            const reason = isApiError(error)
                ? (
                      error.body as
                          | {
                                reason?: string
                            }
                          | undefined
                  )?.reason
                : undefined
            toast.error(
                reason === 'match_missing'
                    ? t('needsMatch')
                    : isApiError(error) && error.status === 409
                      ? t('noVacancy')
                      : t('startFailed'),
            )
        },
    })

    const blocked = !application.vacancyId ? t('noVacancy') : !match ? t('needsMatch') : null
    const moving = cvMoving(cvUnderWay)
    return (
        <section
            aria-labelledby="cv-title"
            className="grid gap-5"
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2
                    id="cv-title"
                    className="display text-3xl"
                >
                    {t('title')}
                </h2>
                <Button
                    type="button"
                    variant={cv ? 'outline' : 'default'}
                    size="sm"
                    disabled={Boolean(blocked) || moving || generate.isPending}
                    aria-busy={generate.isPending || undefined}
                    aria-describedby={blocked ? 'cv-blocked' : undefined}
                    onClick={() => generate.mutate()}
                    className="h-11"
                >
                    {generate.isPending || moving ? (
                        <Loader2Icon
                            aria-hidden="true"
                            className="animate-spin motion-reduce:animate-none"
                        />
                    ) : (
                        <RotateCwIcon aria-hidden="true" />
                    )}
                    {cv || lastFailed ? t('again') : t('make')}
                </Button>
            </div>
            {blocked && (
                <p
                    id="cv-blocked"
                    className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground"
                >
                    {blocked}
                </p>
            )}

            <Progress cv={cvUnderWay} />

            {lastFailed && (
                <p
                    role="alert"
                    className="border border-destructive px-4 py-3 text-sm text-destructive"
                >
                    {t('failed', {
                        version: lastFailed.version,
                        reason: (KNOWN_FAILURES as readonly string[]).includes(lastFailed.failureCode ?? '')
                            ? t(`failures.${lastFailed.failureCode as (typeof KNOWN_FAILURES)[number]}`)
                            : (lastFailed.failureCode ?? '—'),
                    })}
                </p>
            )}

            {!cv && !moving && !blocked && !lastFailed && (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">{t('none')}</p>
            )}

            {shown?.status === 'ready' && (
                <Newest
                    applicationId={application.id}
                    cv={shown}
                    newest={shown.id === cv?.id}
                    publicUrl={cv?.file?.publicUrl ?? null}
                />
            )}

            {versions.data && versions.data.items.length > 0 && (
                <Versions
                    applicationId={application.id}
                    items={versions.data.items}
                    matchId={match?.id ?? null}
                    shownId={shown?.id ?? null}
                    onShow={setShownId}
                />
            )}
        </section>
    )
}

/** The steps of a version on its way: queued, the model writing, the PDF being fitted to its pages. */
function Progress({ cv }: { cv: Cv | null }) {
    const t = useTranslations('pool.cv')
    const at = cv ? STEPS.indexOf(cv.status as (typeof STEPS)[number]) : -1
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
                {cv && at >= 0
                    ? t('moving', {
                          version: cv.version,
                          step: t(`steps.${STEPS[at] ?? 'queued'}`),
                      })
                    : ''}
            </p>
            {cv && at >= 0 && (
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

/** Toggle (the AI-only employment and the AI parts) in or out, and why. */
function useToggleText() {
    const t = useTranslations('pool.cv')
    return (cv: Pick<Cv, 'withAiOnly'>) =>
        cv.withAiOnly === null ? t('toggle.unknown') : cv.withAiOnly ? t('toggle.yes') : t('toggle.no')
}

function Newest({
    applicationId,
    cv,
    newest,
    publicUrl,
}: {
    applicationId: string
    cv: Cv
    newest: boolean
    publicUrl: string | null
}) {
    const t = useTranslations('pool.cv')
    const format = useFormatter()
    const id = useId()
    const toggle = useToggleText()
    const [copied, setCopied] = useState(false)
    const copy = async () => {
        if (!publicUrl) return
        try {
            await navigator.clipboard.writeText(publicUrl)
            setCopied(true)
            toast.success(t('copied'))
        } catch {
            toast.error(t('copyFailed'))
        }
    }
    return (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
            <div className="grid content-start gap-2">
                <iframe
                    // The PDF from this site, shown inline (`?inline=1`); the browser's own viewer draws it.
                    src={`${cvFileUrl(applicationId, cv.id, true)}#view=FitH&toolbar=0`}
                    title={t('preview', {
                        version: cv.version,
                    })}
                    loading="lazy"
                    className="aspect-[1/1.414] w-full border border-foreground bg-white"
                />
                <p className="text-xs text-muted-foreground">{t('previewNote')}</p>
            </div>
            <dl className="grid content-start gap-3 text-sm">
                <div className="grid gap-0.5">
                    <dt className="label text-muted-foreground">{t('version')}</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                        {t('versionValue', {
                            version: cv.version,
                        })}
                        {newest ? (
                            <Badge variant="ok">{t('newest')}</Badge>
                        ) : (
                            <Badge variant="outline">{t('older')}</Badge>
                        )}
                    </dd>
                </div>
                {cv.title && (
                    <div className="grid gap-0.5">
                        <dt className="label text-muted-foreground">{t('cvTitle')}</dt>
                        <dd>{cv.title}</dd>
                    </div>
                )}
                <div className="grid gap-0.5">
                    <dt className="label text-muted-foreground">{t('made')}</dt>
                    <dd>
                        {cv.finishedAt
                            ? format.dateTime(new Date(cv.finishedAt), {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                              })
                            : '—'}
                        {cv.pages
                            ? ` · ${t('pages', {
                                  count: cv.pages,
                              })}`
                            : ''}
                    </dd>
                </div>
                <div className="grid gap-0.5">
                    <dt className="label text-muted-foreground">{t('toggle.label')}</dt>
                    <dd>{toggle(cv)}</dd>
                </div>
                {cv.file && (
                    <div className="grid gap-2">
                        <dt className="label text-muted-foreground">
                            <label htmlFor={`${id}-link`}>{t('publicLink')}</label>
                        </dt>
                        <dd className="grid gap-2">
                            {publicUrl && (
                                <>
                                    <Textarea
                                        // Wraps, so the file name at the end of a long link stays in sight.
                                        id={`${id}-link`}
                                        readOnly
                                        rows={3}
                                        value={publicUrl}
                                        translate="no"
                                        spellCheck={false}
                                        onFocus={event => event.currentTarget.select()}
                                        className="min-h-0 resize-none break-all text-base md:text-xs"
                                    />
                                    <p className="text-xs text-muted-foreground">{t('publicNote')}</p>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={copy}
                                            className="h-11"
                                        >
                                            {copied ? (
                                                <CheckIcon aria-hidden="true" />
                                            ) : (
                                                <CopyIcon aria-hidden="true" />
                                            )}
                                            {t('copy')}
                                        </Button>
                                        <Button
                                            asChild
                                            variant="outline"
                                            size="sm"
                                            className="h-11"
                                        >
                                            <a
                                                href={publicUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                {t('openPublic')}
                                                <ArrowUpRightIcon aria-hidden="true" />
                                                <span className="sr-only">{t('newTab')}</span>
                                            </a>
                                        </Button>
                                    </div>
                                </>
                            )}
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-11 justify-self-start"
                            >
                                <a
                                    href={cvFileUrl(applicationId, cv.id)}
                                    download={cv.file.name}
                                >
                                    <DownloadIcon aria-hidden="true" />
                                    {t('download')}
                                </a>
                            </Button>
                            <p
                                translate="no"
                                className="text-xs break-all text-muted-foreground"
                            >
                                {cv.file.name}
                            </p>
                        </dd>
                    </div>
                )}
            </dl>
        </div>
    )
}

/** Every version, newest first, with what it was made from; any two compared by their plans. */
function Versions({
    applicationId,
    items,
    matchId,
    shownId,
    onShow,
}: {
    applicationId: string
    items: Cv[]
    matchId: string | null
    shownId: string | null
    onShow: (id: string) => void
}) {
    const t = useTranslations('pool.cv')
    const format = useFormatter()
    const toggle = useToggleText()
    const ready = items.filter(item => item.status === 'ready')
    return (
        <div className="grid gap-4">
            <h3 className="label text-muted-foreground">
                {t('versions.title', {
                    count: items.length,
                })}
            </h3>
            <ol className="grid border border-foreground">
                {items.map(item => (
                    <li
                        key={item.id}
                        className={cn(
                            'grid gap-2 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start',
                            item.id === shownId && 'bg-secondary',
                        )}
                    >
                        <div className="grid gap-1 text-sm">
                            <span className="flex flex-wrap items-center gap-2">
                                <span className="font-bold">
                                    {t('versionValue', {
                                        version: item.version,
                                    })}
                                </span>
                                <Badge
                                    variant={
                                        item.status === 'ready' ? 'ok' : item.status === 'failed' ? 'danger' : 'info'
                                    }
                                >
                                    {t(`statuses.${item.status}`)}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                    {format.dateTime(new Date(item.finishedAt ?? item.createdAt), {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    })}
                                </span>
                            </span>
                            <span className="text-xs text-soft">
                                {[
                                    // A queued version has no profile or vacancy version yet: say only what is known.
                                    item.versions.profile != null
                                        && t('versions.profile', {
                                            version: item.versions.profile,
                                        }),
                                    item.versions.vacancy != null
                                        && t('versions.vacancy', {
                                            version: item.versions.vacancy,
                                        }),
                                    t('versions.prompt', {
                                        version: item.versions.prompt,
                                    }),
                                    item.matchId === matchId ? t('versions.currentMatch') : t('versions.olderMatch'),
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </span>
                            <span className="text-xs text-muted-foreground">{toggle(item)}</span>
                        </div>
                        {item.status === 'ready' && (
                            <div className="flex flex-wrap gap-2 sm:justify-end">
                                <Button
                                    type="button"
                                    variant={item.id === shownId ? 'default' : 'outline'}
                                    size="sm"
                                    aria-pressed={item.id === shownId}
                                    onClick={() => onShow(item.id)}
                                    aria-label={t('versions.showFor', {
                                        version: item.version,
                                    })}
                                    className="h-11"
                                >
                                    {t('versions.show')}
                                </Button>
                                <Button
                                    asChild
                                    variant="ghost"
                                    size="sm"
                                    className="h-11"
                                >
                                    <a
                                        href={cvFileUrl(applicationId, item.id)}
                                        download={item.file?.name}
                                        aria-label={t('versions.downloadFor', {
                                            version: item.version,
                                        })}
                                    >
                                        <DownloadIcon aria-hidden="true" />
                                        {t('versions.download')}
                                    </a>
                                </Button>
                            </div>
                        )}
                    </li>
                ))}
            </ol>
            {ready.length >= 2 && <Compare items={ready} />}
        </div>
    )
}

/** Two versions side by side by what the API keeps of them: the plan, not the text. */
function Compare({ items }: { items: Cv[] }) {
    const t = useTranslations('pool.cv.compare')
    const toggle = useToggleText()
    const { cases, employments } = useProfileNames()
    const id = useId()
    const [left, setLeft] = useState(items[1]?.id ?? '')
    const [right, setRight] = useState(items[0]?.id ?? '')
    const a = items.find(item => item.id === left)
    const b = items.find(item => item.id === right)
    const caseList = (cv: Cv | undefined, employmentId: string) =>
        cv?.inputs?.employments.find(item => item.employmentId === employmentId)?.suggested ?? []
    const skillList = (cv: Cv) => cv.inputs?.vacancySkills.map(skill => skill.name).join('; ') || '—'
    const employmentIds = [
        ...new Set(
            [
                a,
                b,
            ].flatMap(cv => cv?.inputs?.employments.map(item => item.employmentId) ?? []),
        ),
    ]
    const rows: {
        label: string
        a: string
        b: string
    }[] =
        a && b
            ? [
                  {
                      label: t('title'),
                      a: a.title ?? '—',
                      b: b.title ?? '—',
                  },
                  {
                      label: t('profile'),
                      a: String(a.versions.profile ?? '—'),
                      b: String(b.versions.profile ?? '—'),
                  },
                  {
                      label: t('vacancy'),
                      a: String(a.versions.vacancy ?? '—'),
                      b: String(b.versions.vacancy ?? '—'),
                  },
                  {
                      label: t('match'),
                      a: a.matchId.slice(0, 8),
                      b: b.matchId.slice(0, 8),
                  },
                  {
                      label: t('toggle'),
                      a: toggle(a),
                      b: toggle(b),
                  },
                  {
                      label: t('pages'),
                      a: String(a.pages ?? '—'),
                      b: String(b.pages ?? '—'),
                  },
                  {
                      label: t('skills'),
                      a: skillList(a),
                      b: skillList(b),
                  },
                  ...employmentIds.map(employmentId => ({
                      label: t('cases', {
                          employment: employments.get(employmentId) ?? employmentId,
                      }),
                      a:
                          caseList(a, employmentId)
                              .map(caseId => cases.get(caseId)?.title ?? caseId)
                              .join('; ') || '—',
                      b:
                          caseList(b, employmentId)
                              .map(caseId => cases.get(caseId)?.title ?? caseId)
                              .join('; ') || '—',
                  })),
              ]
            : []
    const pick = (value: string, onChange: (value: string) => void, label: string, which: string) => (
        <div className="grid gap-1.5">
            <label
                htmlFor={`${id}-${which}`}
                className="label text-muted-foreground"
            >
                {label}
            </label>
            <NativeSelect
                id={`${id}-${which}`}
                value={value}
                onChange={event => onChange(event.target.value)}
                className="w-40 [&_select]:h-11 [&_select]:pl-3.5 [&_select]:text-base md:[&_select]:text-sm"
            >
                {items.map(item => (
                    <NativeSelectOption
                        key={item.id}
                        value={item.id}
                    >
                        {t('option', {
                            version: item.version,
                        })}
                    </NativeSelectOption>
                ))}
            </NativeSelect>
        </div>
    )
    return (
        <details className="group border border-line">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span>{t('summary')}</span>
                <span className="label text-right text-muted-foreground">{t('note')}</span>
            </summary>
            <div className="grid gap-4 border-t border-line p-4">
                <div className="flex flex-wrap gap-4">
                    {pick(left, setLeft, t('left'), 'a')}
                    {pick(right, setRight, t('right'), 'b')}
                </div>
                <section
                    // Scrolls sideways on a phone, so it takes the keyboard too.
                    aria-label={t('caption')}
                    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard (WCAG 2.1.1)
                    tabIndex={0}
                    className="overflow-x-auto overscroll-x-contain outline-none focus-visible:outline-2 focus-visible:outline-ring"
                >
                    <table className="w-full min-w-md text-sm [&_td]:break-words">
                        <caption className="sr-only">{t('caption')}</caption>
                        <thead>
                            <tr className="text-left">
                                <th
                                    scope="col"
                                    className="label w-1/4 py-2 pr-3 text-[0.6875rem] text-muted-foreground"
                                >
                                    {t('what')}
                                </th>
                                <th
                                    scope="col"
                                    className="label py-2 pr-3 text-[0.6875rem] text-muted-foreground"
                                >
                                    {t('option', {
                                        version: a?.version ?? '—',
                                    })}
                                </th>
                                <th
                                    scope="col"
                                    className="label py-2 text-[0.6875rem] text-muted-foreground"
                                >
                                    {t('option', {
                                        version: b?.version ?? '—',
                                    })}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(row => (
                                <tr
                                    key={row.label}
                                    className={cn('border-t border-line align-top', row.a !== row.b && 'bg-warn-soft')}
                                >
                                    <th
                                        scope="row"
                                        className="py-2 pr-3 text-left text-xs font-normal text-muted-foreground"
                                    >
                                        {row.label}
                                        {row.a !== row.b && <span className="sr-only"> {t('differs')}</span>}
                                    </th>
                                    <td className="py-2 pr-3 text-xs">{row.a}</td>
                                    <td className="py-2 text-xs">{row.b}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            </div>
        </details>
    )
}
