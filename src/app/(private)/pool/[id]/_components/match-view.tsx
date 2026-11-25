'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, Loader2Icon, RotateCwIcon } from 'lucide-react'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { poolApi, poolKeys } from '@/lib/api/pool'
import { profileQueries } from '@/lib/api/profile'
import { type ApplicationView, type Match, type MatchRequirement, type MatchResult } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { FitBadge } from '../../_components/pool-badges'
import { Block } from './application-screen'

const COVERAGE_VARIANT = {
    closed: 'ok',
    partial: 'warn',
    missing: 'danger',
} as const satisfies Record<MatchRequirement['coverage'], string>

/**
 * `check`: something to ask before applying, not a reason against. The generator sends it,
 * the OpenAPI document does not list it yet (a contract mismatch), so it is compared as a string.
 */
const isCheck = (kind: string) => kind === 'check'

/** Case ids to "title · company" from the profile, for the match's evidence. */
function useCaseNames() {
    const profile = useQuery(profileQueries.current(browserApi))
    const document = profile.data?.document
    const companies = new Map(
        (document?.employments ?? []).map(employment => [
            employment.id,
            employment.company.name,
        ]),
    )
    return new Map(
        (document?.cases ?? []).map(item => [
            item.id,
            {
                title: item.title,
                company: companies.get(item.employmentId) ?? item.employmentId,
            },
        ]),
    )
}

/**
 * The match of the vacancy with the profile: how much of it the profile covers, whether the base
 * CV does, the group Tailor suggests next to the one set, red flags and, for every requirement,
 * the cases that close it. A match under way is followed (the query polls) and can be run again.
 */
export function MatchView({ view }: { view: ApplicationView }) {
    const t = useTranslations('pool.match')
    const pool = useTranslations('pool')
    const format = useFormatter()
    const queryClient = useQueryClient()
    const { application, match, matchUnderWay } = view

    const run = useMutation({
        mutationKey: [
            ...poolKeys.application(application.id),
            'match',
        ],
        mutationFn: (force: boolean) => poolApi.match(browserApi, application.id, force),
        onSuccess: () => {
            toast.success(t('started'))
            void queryClient.invalidateQueries({
                queryKey: poolKeys.application(application.id),
            })
        },
        onError: error => toast.error(isApiError(error) && error.status === 409 ? t('noVacancy') : t('startFailed')),
    })
    const setGroup = useMutation({
        mutationKey: [
            ...poolKeys.application(application.id),
            'group',
        ],
        mutationFn: (group: NonNullable<Match['group']>) =>
            poolApi.update(browserApi, application.id, {
                group,
                baseRevision: application.revision,
            }),
        onSuccess: () =>
            void queryClient.invalidateQueries({
                queryKey: poolKeys.all,
            }),
        onError: () => toast.error(pool('edit.failed')),
    })

    const moving = matchUnderWay && (matchUnderWay.status === 'queued' || matchUnderWay.status === 'running')
    const result = match?.result ?? null
    const runButton = application.vacancyId && (
        <Button
            type="button"
            variant={match ? 'outline' : 'default'}
            size="sm"
            disabled={Boolean(moving) || run.isPending}
            aria-busy={run.isPending || undefined}
            onClick={() => run.mutate(Boolean(match))}
            className="h-11"
        >
            {run.isPending ? (
                <Loader2Icon
                    aria-hidden="true"
                    className="animate-spin motion-reduce:animate-none"
                />
            ) : (
                <RotateCwIcon aria-hidden="true" />
            )}
            {match ? t('again') : t('run')}
        </Button>
    )

    return (
        <section
            aria-labelledby="match-title"
            className="grid gap-6"
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2
                    id="match-title"
                    className="display text-3xl"
                >
                    {t('title')}
                </h2>
                {runButton}
            </div>
            <p
                role="status"
                className={cn('text-sm', moving ? 'flex items-center gap-2 text-info' : 'sr-only')}
            >
                {moving && (
                    <Loader2Icon
                        aria-hidden="true"
                        className="size-4 animate-spin motion-reduce:animate-none"
                    />
                )}
                {moving ? t(`moving.${matchUnderWay.status as 'queued'}`) : ''}
            </p>
            {matchUnderWay?.status === 'failed' && (
                <p className="border border-destructive px-4 py-3 text-sm text-destructive">
                    {t('failed', {
                        code: matchUnderWay.failureCode ?? '—',
                    })}
                </p>
            )}
            {!result && !moving && (
                <p className="border border-dashed border-line px-4 py-3 text-sm text-muted-foreground">
                    {application.vacancyId ? t('none') : t('noneWaiting')}
                </p>
            )}
            {match && result && (
                <>
                    <Verdict
                        result={result}
                        setGroupTo={application.group}
                        onTakeGroup={group => setGroup.mutate(group)}
                        taking={setGroup.isPending}
                    />
                    <Requirements result={result} />
                    <Block
                        id="match-versions"
                        title={t('versions.title')}
                    >
                        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-sm">
                            <dt className="text-muted-foreground">{t('versions.model')}</dt>
                            <dd translate="no">{match.versions.model}</dd>
                            <dt className="text-muted-foreground">{t('versions.prompt')}</dt>
                            <dd>
                                {t('versions.promptValue', {
                                    prompt: match.versions.prompt,
                                    format: match.versions.format,
                                })}
                            </dd>
                            <dt className="text-muted-foreground">{t('versions.inputs')}</dt>
                            <dd>
                                {t('versions.inputsValue', {
                                    profile: match.versions.profile ?? '—',
                                    vacancy: match.versions.vacancy ?? '—',
                                })}
                            </dd>
                            <dt className="text-muted-foreground">{t('versions.at')}</dt>
                            <dd>
                                {format.dateTime(new Date(match.finishedAt ?? match.createdAt), {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                })}
                                {match.reusedFrom ? ` · ${t('versions.reused')}` : ''}
                            </dd>
                        </dl>
                        {result.corrections.length > 0 && (
                            <ul className="grid gap-1 text-xs text-warn">
                                {result.corrections.map(correction => (
                                    <li key={correction}>{correction}</li>
                                ))}
                            </ul>
                        )}
                    </Block>
                </>
            )}
        </section>
    )
}

function Verdict({
    result,
    setGroupTo,
    onTakeGroup,
    taking,
}: {
    result: MatchResult
    setGroupTo: Match['group']
    onTakeGroup: (group: NonNullable<Match['group']>) => void
    taking: boolean
}) {
    const t = useTranslations('pool.match')
    const pool = useTranslations('pool')
    const textOf = new Map(
        result.requirements.map(item => [
            item.id,
            item.text,
        ]),
    )
    return (
        <div className="grid gap-5">
            <div className="flex flex-wrap items-center gap-2">
                <FitBadge
                    fit={result.fit}
                    score={result.score}
                />
                <span className="text-sm text-soft">
                    {t('counts', {
                        closed: result.counts.mustClosed,
                        partial: result.counts.mustPartial,
                        missing: result.counts.mustMissing,
                        must: result.counts.must,
                    })}
                </span>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-soft">{result.summary}</p>

            <dl className="grid gap-4 sm:grid-cols-2">
                <div className="grid content-start gap-1.5 border border-line p-4">
                    <dt className="label text-muted-foreground">{t('group.title')}</dt>
                    <dd className="grid gap-1.5 text-sm">
                        <span className="flex flex-wrap items-center gap-2">
                            <span>{t('group.suggested')}</span>
                            <Badge variant="default">{result.group}</Badge>
                            <span className="text-muted-foreground">{t('group.set')}</span>
                            <Badge variant="outline">{setGroupTo ?? pool('groups.none')}</Badge>
                        </span>
                        <span className="text-xs text-muted-foreground">{result.groupRule}</span>
                        <span className="text-xs text-muted-foreground">
                            {t('group.model', {
                                group: result.modelGroup,
                                reason: result.modelGroupReason,
                            })}
                        </span>
                        {setGroupTo !== result.group && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={taking}
                                onClick={() => onTakeGroup(result.group)}
                                className="h-11 justify-self-start"
                            >
                                {t('group.take', {
                                    group: result.group,
                                })}
                            </Button>
                        )}
                    </dd>
                </div>
                <div className="grid content-start gap-1.5 border border-line p-4">
                    <dt className="label text-muted-foreground">{t('baseCv.title')}</dt>
                    <dd className="grid gap-1.5 text-sm">
                        <Badge
                            variant={result.baseCv.coversMusts ? 'ok' : 'warn'}
                            className="justify-self-start"
                        >
                            {result.baseCv.coversMusts ? t('baseCv.yes') : t('baseCv.no')}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                            {result.baseCv.withAiOnly ? t('baseCv.withAi') : t('baseCv.withoutAi')}
                        </span>
                        {result.baseCv.uncovered.length > 0 && (
                            <span className="text-xs text-soft">
                                {t('baseCv.uncovered', {
                                    list: result.baseCv.uncovered
                                        .map(id => `${id} ${textOf.get(id) ?? ''}`.trim())
                                        .join('; '),
                                })}
                            </span>
                        )}
                        {result.baseCv.missingSkills.length > 0 && (
                            <span className="text-xs text-soft">
                                {t('baseCv.skills', {
                                    list: result.baseCv.missingSkills.join(', '),
                                })}
                            </span>
                        )}
                    </dd>
                </div>
            </dl>

            <div className="grid gap-2">
                <h3 className="label text-muted-foreground">
                    {t('flags.title', {
                        count: result.redFlags.length,
                    })}
                </h3>
                {result.redFlags.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('flags.none')}</p>
                ) : (
                    <ul className="grid gap-2">
                        {result.redFlags.map(flag => (
                            <li
                                key={`${flag.kind}-${flag.text}`}
                                className={cn(
                                    'grid gap-1 border px-4 py-3 text-sm',
                                    isCheck(flag.kind)
                                        ? 'border-warn/50 bg-warn-soft'
                                        : 'border-destructive/50 bg-danger-soft',
                                )}
                            >
                                <span className="flex flex-wrap items-center gap-2">
                                    <Badge variant={isCheck(flag.kind) ? 'warn' : 'danger'}>
                                        {t.has(`flags.kinds.${flag.kind}` as never)
                                            ? t(`flags.kinds.${flag.kind}` as never)
                                            : flag.kind}
                                    </Badge>
                                    <span className="text-xs text-muted-foreground">{t(`flags.by.${flag.by}`)}</span>
                                </span>
                                <span>{flag.text}</span>
                                {flag.quote && (
                                    <span className="text-xs text-muted-foreground">
                                        {t('quote', {
                                            quote: flag.quote,
                                        })}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                    <h3 className="label text-muted-foreground">{t('skills.missing')}</h3>
                    {result.missingSkills.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{t('skills.noneMissing')}</p>
                    ) : (
                        <div className="flex flex-wrap gap-1.5">
                            {result.missingSkills.map(skill => (
                                <Badge
                                    key={skill}
                                    variant="warn"
                                    translate="no"
                                >
                                    {skill}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>
                <div className="grid content-start gap-2">
                    <h3 className="label text-muted-foreground">{t('skills.nice')}</h3>
                    {result.missingNiceSkills.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{t('skills.noneMissing')}</p>
                    ) : (
                        <div className="flex flex-wrap gap-1.5">
                            {result.missingNiceSkills.map(skill => (
                                <Badge
                                    key={skill}
                                    variant="outline"
                                    translate="no"
                                >
                                    {skill}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

/** Each requirement: how far the profile covers it, by which cases, why, and whether the base CV prints it. */
function Requirements({ result }: { result: MatchResult }) {
    const t = useTranslations('pool.match')
    const importance = useTranslations('vacancies.importance')
    const cases = useCaseNames()
    const caseLinks = (item: MatchRequirement) =>
        item.caseIds.length === 0 ? (
            <span className="text-muted-foreground">—</span>
        ) : (
            <ul className="grid gap-1">
                {item.caseIds.map(caseId => {
                    const named = cases.get(caseId)
                    return (
                        <li key={caseId}>
                            <Link
                                href="/profile?section=cases"
                                className="underline-offset-4 hover:underline"
                            >
                                <span
                                    translate="no"
                                    className="text-muted-foreground"
                                >
                                    {caseId}
                                </span>{' '}
                                {named ? named.title : t('caseUnknown')}
                                {named && <span className="text-muted-foreground"> · {named.company}</span>}
                            </Link>
                        </li>
                    )
                })}
            </ul>
        )
    const coverage = (item: MatchRequirement) => (
        <Badge variant={COVERAGE_VARIANT[item.coverage]}>{t(`coverage.${item.coverage}`)}</Badge>
    )
    const importanceOf = (item: MatchRequirement) =>
        importance.has(item.importance as never) ? importance(item.importance as never) : item.importance
    return (
        <Block
            id="match-requirements"
            title={t('requirements.title', {
                count: result.requirements.length,
            })}
        >
            <table className="hidden w-full border border-foreground text-sm md:table">
                <caption className="sr-only">{t('requirements.caption')}</caption>
                <thead>
                    <tr className="bg-foreground text-left text-background">
                        <th
                            scope="col"
                            className="label w-12 px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('requirements.id')}
                        </th>
                        <th
                            scope="col"
                            className="label w-[42%] px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('requirements.text')}
                        </th>
                        <th
                            scope="col"
                            className="label w-28 px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('requirements.coverage')}
                        </th>
                        <th
                            scope="col"
                            className="label px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('requirements.cases')}
                        </th>
                        <th
                            scope="col"
                            className="label w-20 px-3 py-2.5 text-[0.6875rem] font-bold"
                        >
                            {t('requirements.baseCv')}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {result.requirements.map(item => (
                        <tr
                            key={item.id}
                            className="border-t border-line align-top"
                        >
                            <td className="px-3 py-3 text-xs text-muted-foreground">{item.id}</td>
                            <td className="px-3 py-3">
                                <div className="grid gap-1">
                                    <span className="font-bold">{item.text}</span>
                                    <span className="label text-[0.625rem] text-muted-foreground">
                                        {importanceOf(item)}
                                    </span>
                                    <span className="text-xs leading-relaxed text-soft">{item.why}</span>
                                </div>
                            </td>
                            <td className="px-3 py-3">{coverage(item)}</td>
                            <td className="px-3 py-3 text-xs">{caseLinks(item)}</td>
                            <td className="px-3 py-3">
                                {item.inBaseCv ? (
                                    <CheckIcon
                                        aria-label={t('requirements.inBaseCv')}
                                        className="size-4 text-ok"
                                    />
                                ) : (
                                    <span className="sr-only">{t('requirements.notInBaseCv')}</span>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <ol className="grid border border-foreground md:hidden">
                {result.requirements.map(item => (
                    <li
                        key={item.id}
                        className="grid gap-2 border-t border-line px-3.5 py-3 first:border-t-0"
                    >
                        <span className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-muted-foreground">{item.id}</span>
                            {coverage(item)}
                            <span className="label text-[0.625rem] text-muted-foreground">{importanceOf(item)}</span>
                            {item.inBaseCv && <Badge variant="outline">{t('requirements.inBaseCv')}</Badge>}
                        </span>
                        <span className="text-sm font-bold">{item.text}</span>
                        <span className="text-xs leading-relaxed text-soft">{item.why}</span>
                        <div className="text-xs">{caseLinks(item)}</div>
                    </li>
                ))}
            </ol>
        </Block>
    )
}
