'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRightIcon, Loader2Icon } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useFormatter, useTranslations } from 'next-intl'
import { type ReactNode } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { type VacancyDocument, type VacancySkill, type VacancyView } from '@/lib/api/types'
import { vacanciesApi, vacancyKeys, vacancyQueries } from '@/lib/api/vacancies'
import { cn } from '@/lib/utils'
import { shortLink } from '@/lib/vacancies/intake'
import { StaleMark } from '../../../pool/_components/stale'
import { AddToPool } from '../../_components/add-to-pool'
import { usePlace, VacancyBadges } from '../../_components/vacancy-facts'
import { Reparse } from './reparse'
import { RequirementsTable } from './requirements-table'

const VERSION_PARAM = 'version'

/** A block of the card: a small caps title and what is under it. */
function Block({
    title,
    children,
    className,
    id,
}: {
    title: string
    children: ReactNode
    className?: string
    id?: string
}) {
    return (
        <section
            aria-labelledby={id}
            className={cn('grid content-start gap-3', className)}
        >
            <h2
                id={id}
                className="label text-muted-foreground"
            >
                {title}
            </h2>
            {children}
        </section>
    )
}

/** The name of a skill as the vacancy writes it, and the usual spelling when the parser gives one that differs. */
function skillNames(skill: VacancySkill): {
    written: string
    canonical: string | null
} {
    const canonical = (
        skill as VacancySkill & {
            canonical?: string | null
        }
    ).canonical
    return {
        written: skill.name,
        canonical: canonical && canonical !== skill.name ? canonical : null,
    }
}

function Skills({ skills }: { skills: VacancySkill[] }) {
    const t = useTranslations('vacancies.card.skills')
    const groups = [
        'technology',
        'keyword',
    ] as const
    // Skills of which any one will do share a label ("database": PostgreSQL or MySQL).
    const anyOf = [
        ...Map.groupBy(
            skills.filter(skill => skill.oneOf),
            skill => skill.oneOf as string,
        ),
    ].map(
        ([label, list]) =>
            [
                label,
                list.map(skill => skill.name),
            ] as const,
    )
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            {groups.map(kind => {
                const list = skills.filter(skill => skill.kind === kind)
                return (
                    <div
                        key={kind}
                        className="grid content-start gap-2"
                    >
                        <h3 className="text-sm font-bold">
                            {t(kind)} <span className="label text-muted-foreground">{list.length}</span>
                        </h3>
                        {list.length === 0 ? (
                            <p className="text-xs text-muted-foreground">{t('none')}</p>
                        ) : (
                            <ul className="flex flex-wrap gap-1.5">
                                {list.map(skill => {
                                    const { written, canonical } = skillNames(skill)
                                    return (
                                        <li key={`${kind}-${written}`}>
                                            <Badge
                                                variant={skill.required ? 'default' : 'outline'}
                                                translate="no"
                                                title={
                                                    canonical
                                                        ? t('canonical', {
                                                              name: canonical,
                                                          })
                                                        : undefined
                                                }
                                            >
                                                {written}
                                                {canonical && <span className="opacity-70">→ {canonical}</span>}
                                                <span className="sr-only">
                                                    {skill.required ? t('required') : t('optional')}
                                                </span>
                                            </Badge>
                                        </li>
                                    )
                                })}
                            </ul>
                        )}
                    </div>
                )
            })}
            {anyOf.length > 0 && (
                <ul className="grid gap-1 text-xs text-soft sm:col-span-2">
                    {anyOf.map(([label, names]) => (
                        <li key={label}>
                            {t('anyOf', {
                                label,
                                names: names.join(' / '),
                            })}
                        </li>
                    ))}
                </ul>
            )}
            <p className="text-xs text-muted-foreground sm:col-span-2">{t('legend')}</p>
        </div>
    )
}

function Salary({ salary }: { salary: NonNullable<VacancyDocument['salary']> }) {
    const t = useTranslations('vacancies.card')
    const format = useFormatter()
    const amount = (value: number) =>
        salary.currency
            ? format.number(value, {
                  style: 'currency',
                  currency: salary.currency,
                  maximumFractionDigits: 0,
              })
            : format.number(value)
    const range =
        salary.min !== null && salary.max !== null
            ? `${amount(salary.min)} – ${amount(salary.max)}`
            : salary.min !== null
              ? t('salaryFrom', {
                    amount: amount(salary.min),
                })
              : salary.max !== null
                ? t('salaryUpTo', {
                      amount: amount(salary.max),
                  })
                : null
    if (!range) return null
    return (
        <Badge variant="outline">
            {salary.period
                ? t('salaryPer', {
                      amount: range,
                      period: salary.period,
                  })
                : range}
        </Badge>
    )
}

/**
 * The card of a vacancy (the mock's "Vacancy card"): who and where, the requirement
 * table, skills, how to apply, the AI flags with their reasons, the raw text and how it
 * was parsed, versions and duplicates. `?version=N` shows an older version, read only.
 */
export function VacancyCard({ id }: { id: string }) {
    const t = useTranslations('vacancies')
    const format = useFormatter()
    const place = usePlace()
    const params = useSearchParams()
    const queryClient = useQueryClient()
    const versionParam = Number(params.get(VERSION_PARAM))
    const card = useQuery(vacancyQueries.card(browserApi, id))
    const current = card.data?.vacancy.version
    const older = Number.isInteger(versionParam) && versionParam > 0 && versionParam !== current ? versionParam : null
    const version = useQuery({
        ...vacancyQueries.version(browserApi, id, older ?? 0),
        enabled: older !== null,
    })
    const state = useMutation({
        mutationKey: [
            ...vacancyKeys.card(id),
            'state',
        ],
        mutationFn: (close: boolean) =>
            close ? vacanciesApi.close(browserApi, id) : vacanciesApi.reopen(browserApi, id),
        onSuccess: (summary, close) => {
            queryClient.setQueryData(vacancyKeys.card(id), (view: VacancyView | undefined) =>
                view
                    ? {
                          ...view,
                          vacancy: summary,
                      }
                    : view,
            )
            void queryClient.invalidateQueries({
                queryKey: vacancyKeys.lists(),
            })
            void queryClient.invalidateQueries({
                queryKey: vacancyKeys.facetsAll(),
            })
            toast.success(close ? t('card.closed') : t('card.reopened'))
        },
        onError: () => toast.error(t('card.stateFailed')),
    })

    if (card.isPending)
        return (
            <p
                role="status"
                className="flex items-center gap-2.5 text-muted-foreground"
            >
                <Loader2Icon
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                />
                {t('card.loading')}
            </p>
        )
    if (card.isError)
        return (
            <div
                role="alert"
                className="grid justify-items-start gap-3 border border-destructive p-4"
            >
                <p>{card.error.status === 404 ? t('card.notFound') : t('card.failed')}</p>
                {card.error.status === 404 ? (
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                    >
                        <Link href="/vacancies">{t('card.back')}</Link>
                    </Button>
                ) : (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => card.refetch()}
                    >
                        {t('list.retry')}
                    </Button>
                )}
            </div>
        )

    const view = card.data
    const vacancy = view.vacancy
    const shown = older && version.data ? version.data : null
    const document = shown?.document ?? view.document
    const quoteCheck = shown?.quoteCheck ?? view.quoteCheck
    const closed = vacancy.state === 'closed'
    const original = view.duplicates.find(other => other.id === vacancy.duplicateOf)
    const title = document.title ?? t('list.untitled')

    return (
        <article
            aria-labelledby="vacancy-title"
            className="grid gap-8"
        >
            <header className="grid gap-4">
                <p className="label text-muted-foreground">
                    <Link
                        href="/vacancies"
                        className="hover:text-foreground"
                    >
                        {t('heading')}
                    </Link>
                    {' / '}
                    {document.company ?? t('list.untitled')}
                </p>
                <h1
                    id="vacancy-title"
                    className="display text-5xl"
                >
                    {title}
                </h1>
                <div className="flex flex-wrap gap-1.5">
                    <VacancyBadges
                        vacancy={{
                            ...vacancy,
                            role: document.role,
                            primaryTech: document.primaryTech,
                            aiRole: document.aiRole,
                            aiRequirements: document.aiRequirements,
                            kind: document.kind,
                        }}
                        inverted
                    />
                    {place(document) && (
                        <Badge
                            // A long place wraps on a phone.
                            variant="outline"
                            className="h-auto min-h-6 shrink whitespace-normal"
                        >
                            {place(document)}
                        </Badge>
                    )}
                    {view.parse.stale && <StaleMark />}
                    {document.salary && <Salary salary={document.salary} />}
                    {document.seniority && <Badge variant="outline">{document.seniority}</Badge>}
                    {document.employmentType && (
                        <Badge variant="outline">{t(`employment.${document.employmentType}`)}</Badge>
                    )}
                    {document.language && (
                        <Badge
                            variant="outline"
                            translate="no"
                        >
                            {document.language}
                        </Badge>
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {vacancy.url && (
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-11"
                        >
                            <a
                                href={vacancy.url}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {t('card.original')}
                                <ArrowUpRightIcon aria-hidden="true" />
                                <span className="sr-only">{t('card.newTab')}</span>
                            </a>
                        </Button>
                    )}
                    <AddToPool
                        vacancyId={vacancy.id}
                        name={title}
                    />
                    <Reparse id={vacancy.id} />
                    <Button
                        type="button"
                        variant={closed ? 'default' : 'ghost'}
                        size="sm"
                        disabled={state.isPending}
                        aria-busy={state.isPending || undefined}
                        onClick={() => state.mutate(!closed)}
                        className="h-11"
                    >
                        {state.isPending && (
                            <Loader2Icon
                                aria-hidden="true"
                                className="animate-spin motion-reduce:animate-none"
                            />
                        )}
                        {closed ? t('card.reopen') : t('card.close')}
                    </Button>
                    {closed && vacancy.closedAt && (
                        <span className="text-xs text-muted-foreground">
                            {t('card.closedAt', {
                                date: format.dateTime(new Date(vacancy.closedAt), {
                                    dateStyle: 'medium',
                                }),
                            })}
                        </span>
                    )}
                </div>
            </header>

            {vacancy.duplicateOf && (
                <p className="border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
                    {t.rich('card.duplicateOf', {
                        link: chunks => (
                            <Link
                                href={`/vacancies/${vacancy.duplicateOf}`}
                                className="font-bold underline underline-offset-4"
                            >
                                {chunks}
                            </Link>
                        ),
                        name: original
                            ? [
                                  original.title,
                                  original.company,
                              ]
                                  .filter(Boolean)
                                  .join(' · ')
                            : t('card.anotherVacancy'),
                    })}
                </p>
            )}
            {shown && (
                <div className="flex flex-wrap items-center justify-between gap-3 border border-signal p-4">
                    <p className="text-sm font-bold">
                        {t('card.viewingVersion', {
                            version: shown.version,
                            date: format.dateTime(new Date(shown.createdAt), {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                            }),
                        })}
                    </p>
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                    >
                        <Link href={`/vacancies/${id}`}>{t('card.backToCurrent')}</Link>
                    </Button>
                </div>
            )}
            {view.unavailable.length > 0 && (
                <p className="border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
                    {t('card.unavailable', {
                        services: view.unavailable.join(', '),
                    })}
                </p>
            )}

            <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="grid min-w-0 content-start gap-8">
                    {document.summary && (
                        <p className="max-w-3xl text-sm leading-relaxed text-soft">{document.summary}</p>
                    )}
                    <Block
                        id="requirements-title"
                        title={t('card.requirements.title', {
                            count: document.requirementItems.length,
                        })}
                    >
                        {document.requirementItems.length === 0 && quoteCheck.dropped.length === 0 ? (
                            <p className="text-sm text-muted-foreground">{t('card.requirements.none')}</p>
                        ) : (
                            <RequirementsTable
                                items={document.requirementItems}
                                dropped={quoteCheck.dropped}
                            />
                        )}
                    </Block>
                    <Block
                        id="skills-title"
                        title={t('card.skills.title')}
                    >
                        <Skills skills={document.skills} />
                    </Block>
                    {view.raw && (
                        <Block
                            id="raw-title"
                            title={t('card.raw.title')}
                        >
                            <details className="group border border-line">
                                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                                    <span>
                                        {t('card.raw.summary', {
                                            length: view.raw.text.length,
                                            reader: view.raw.reader ?? '—',
                                            revision: view.raw.revision,
                                        })}
                                    </span>
                                    <span className="label text-muted-foreground group-open:hidden">
                                        {t('card.raw.show')}
                                    </span>
                                    <span className="label hidden text-muted-foreground group-open:inline">
                                        {t('card.raw.hide')}
                                    </span>
                                </summary>
                                <section
                                    // Scrolls on its own: the keyboard reaches it too.
                                    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable (WCAG 2.1.1).
                                    tabIndex={0}
                                    aria-label={t('card.raw.title')}
                                    className="max-h-[32rem] overflow-auto overscroll-contain border-t border-line p-4 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                                >
                                    <pre className="font-sans text-xs leading-relaxed whitespace-pre-wrap text-soft">
                                        {view.raw.text}
                                    </pre>
                                </section>
                            </details>
                            {view.raw.newer && <p className="text-xs text-warn">{t('card.raw.newer')}</p>}
                        </Block>
                    )}
                    <Block
                        id="report-title"
                        title={t('card.report.title')}
                    >
                        <ParseReport view={view} />
                    </Block>
                </div>

                <aside className="grid content-start gap-8 border-t border-line pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                    <Block
                        id="ai-title"
                        title={t('card.ai.title')}
                    >
                        <dl className="grid gap-3 text-sm">
                            <div className="grid gap-1">
                                <dt className="flex items-center gap-2">
                                    {t('card.ai.requirements')}
                                    <Badge variant={document.aiRequirements ? 'info' : 'outline'}>
                                        {document.aiRequirements ? t('card.yes') : t('card.no')}
                                    </Badge>
                                </dt>
                            </div>
                            <div className="grid gap-1">
                                <dt className="flex items-center gap-2">
                                    {t('card.ai.role')}
                                    <Badge variant={document.aiRole ? 'info' : 'outline'}>
                                        {document.aiRole ? t('card.yes') : t('card.no')}
                                    </Badge>
                                </dt>
                                {document.aiRoleReason && (
                                    <dd className="text-xs leading-relaxed text-muted-foreground">
                                        {document.aiRoleReason}
                                    </dd>
                                )}
                            </div>
                            <div className="grid gap-1">
                                <dt className="flex items-center gap-2">
                                    {t('card.kind')}
                                    <Badge variant={document.kind === 'general' ? 'warn' : 'outline'}>
                                        {t(`kinds.${document.kind}`)}
                                    </Badge>
                                </dt>
                                {document.kindReason && (
                                    <dd className="text-xs leading-relaxed text-muted-foreground">
                                        {document.kindReason}
                                    </dd>
                                )}
                            </div>
                        </dl>
                    </Block>
                    <Apply
                        view={view}
                        document={document}
                    />
                    {document.tags.length > 0 && (
                        <Block
                            id="tags-title"
                            title={t('card.tags')}
                        >
                            <ul className="flex flex-wrap gap-1.5">
                                {document.tags.map(tag => (
                                    <li key={tag}>
                                        <Badge
                                            asChild
                                            variant="outline"
                                        >
                                            <Link
                                                href={`/vacancies?tags=${encodeURIComponent(tag)}`}
                                                translate="no"
                                            >
                                                {tag}
                                            </Link>
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        </Block>
                    )}
                    {(document.companyDescription || document.regions.length > 0) && (
                        <Block
                            id="company-title"
                            title={t('card.company')}
                        >
                            {document.companyDescription && (
                                <p className="text-sm leading-relaxed text-soft">{document.companyDescription}</p>
                            )}
                            {document.regions.length > 0 && (
                                <p className="text-xs text-muted-foreground">
                                    {t('card.regions', {
                                        regions: document.regions.join(', '),
                                    })}
                                </p>
                            )}
                        </Block>
                    )}
                    <Block
                        id="versions-title"
                        title={t('card.versions.title')}
                    >
                        <ul className="border border-line">
                            {view.versions.map(item => {
                                const active = (older ?? current) === item.version
                                return (
                                    <li
                                        key={item.version}
                                        className="border-t border-line first:border-t-0"
                                    >
                                        <Link
                                            href={
                                                item.version === current
                                                    ? `/vacancies/${id}`
                                                    : `/vacancies/${id}?${VERSION_PARAM}=${item.version}`
                                            }
                                            aria-current={active ? 'true' : undefined}
                                            className="grid min-h-11 gap-0.5 px-3 py-2 text-sm outline-none hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current]:bg-foreground aria-[current]:text-background"
                                        >
                                            <span className="flex items-center gap-2 font-bold">
                                                {t('card.versions.item', {
                                                    version: item.version,
                                                })}
                                                {item.version === current && (
                                                    <span className="label text-[0.625rem]">
                                                        {t('card.versions.current')}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="text-xs opacity-80">
                                                {format.dateTime(new Date(item.createdAt), {
                                                    dateStyle: 'medium',
                                                    timeStyle: 'short',
                                                })}
                                                {' · '}
                                                {t('card.versions.meta', {
                                                    prompt: item.promptVersion,
                                                    model: item.model,
                                                })}
                                            </span>
                                        </Link>
                                    </li>
                                )
                            })}
                        </ul>
                    </Block>
                    {view.duplicates.length > 0 && (
                        <Block
                            id="duplicates-title"
                            title={t('card.duplicates.title', {
                                count: view.duplicates.length,
                            })}
                        >
                            <ul className="grid gap-2">
                                {view.duplicates.map(other => (
                                    <li key={other.id}>
                                        <Link
                                            href={`/vacancies/${other.id}`}
                                            className="grid gap-0.5 text-sm underline-offset-4 hover:underline"
                                        >
                                            <span className="font-bold">{other.title ?? t('list.untitled')}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {[
                                                    other.company,
                                                    other.url ? shortLink(other.url) : null,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </Block>
                    )}
                </aside>
            </div>
        </article>
    )
}

/** How to apply: the form the reader found (its questions) and the channels the posting names. */
function Apply({ view, document }: { view: VacancyView; document: VacancyDocument }) {
    const t = useTranslations('vacancies.card.apply')
    const form = view.applyForm
    if (!form && document.applyChannels.length === 0)
        return (
            <Block
                id="apply-title"
                title={t('title')}
            >
                <p className="text-sm text-muted-foreground">{t('none')}</p>
            </Block>
        )
    return (
        <Block
            id="apply-title"
            title={t('title')}
        >
            {form && (
                <div className="grid gap-2">
                    <p className="text-sm font-bold">
                        {t('form', {
                            source: form.source,
                        })}
                    </p>
                    <ul className="grid gap-1.5">
                        {form.fields.map(field => (
                            <li
                                key={field.key}
                                className="grid gap-0.5 border-t border-line pt-1.5 text-sm first:border-t-0 first:pt-0"
                            >
                                <span>{field.label || field.key}</span>
                                <span className="text-xs text-muted-foreground">
                                    <span className="label text-[0.625rem]">
                                        {t(`fieldTypes.${field.type}`)}
                                        {field.required ? ` · ${t('required')}` : ''}
                                    </span>
                                    {field.type !== 'boolean' && field.options && field.options.length > 0 && (
                                        <span className="block">
                                            {field.options.slice(0, 4).join(' / ')}
                                            {field.options.length > 4 ? ' …' : ''}
                                        </span>
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {document.applyChannels.length > 0 && (
                <ul className="grid gap-1.5">
                    {document.applyChannels.map(channel => (
                        <li
                            key={`${channel.kind}-${channel.value}`}
                            className="grid gap-0.5 text-sm"
                        >
                            <span className="label text-[0.625rem] text-muted-foreground">
                                {t(`channels.${channel.kind}`)}
                            </span>
                            {/^https?:\/\//.test(channel.value) ? (
                                <a
                                    href={channel.value}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    translate="no"
                                    className="break-all underline underline-offset-4 hover:text-muted-foreground"
                                >
                                    {shortLink(channel.value)}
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
                    ))}
                </ul>
            )}
        </Block>
    )
}

/** How the text became this card: the prompt and model, what the checks kept and changed, the parser's warnings. */
function ParseReport({ view }: { view: VacancyView }) {
    const t = useTranslations('vacancies.card.report')
    const report = view.parseReport
    const source = view.source
    const warnings = view.document.warnings
    return (
        <div className="grid gap-3 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
                <dt className="text-muted-foreground">{t('model')}</dt>
                <dd translate="no">{source.model}</dd>
                <dt className="text-muted-foreground">{t('prompt')}</dt>
                <dd>
                    {t('versions', {
                        prompt: source.promptVersion,
                        format: source.formatVersion,
                    })}
                </dd>
                <dt className="text-muted-foreground">{t('quotes')}</dt>
                <dd>
                    {t('kept', {
                        kept: view.quoteCheck.kept,
                        total: view.quoteCheck.total,
                    })}
                </dd>
                {report && (
                    <>
                        <dt className="text-muted-foreground">{t('skills')}</dt>
                        <dd>
                            {t('kept', {
                                kept: report.skills.kept,
                                total: report.skills.total,
                            })}
                        </dd>
                    </>
                )}
            </dl>
            {report && report.skills.respelled.length > 0 && (
                <p className="text-xs text-muted-foreground">
                    {t('respelled', {
                        list: report.skills.respelled.map(item => `${item.from} → ${item.to}`).join(', '),
                    })}
                </p>
            )}
            {report && report.skills.rekinded.length > 0 && (
                <p className="text-xs text-muted-foreground">
                    {t('rekinded', {
                        list: report.skills.rekinded.map(item => item.name).join(', '),
                    })}
                </p>
            )}
            {report && report.skills.merged.length > 0 && (
                <p className="text-xs text-muted-foreground">
                    {t('merged', {
                        list: report.skills.merged.join(', '),
                    })}
                </p>
            )}
            {!report && <p className="text-xs text-muted-foreground">{t('noReport')}</p>}
            {warnings.length > 0 && (
                <ul className="grid gap-1">
                    {warnings.map(warning => (
                        <li
                            key={warning}
                            className="text-xs text-warn"
                        >
                            {warning}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
