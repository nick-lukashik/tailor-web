'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { Button } from '@nick-lukashik/ui/button'
import { useMutation, useQuery } from '@tanstack/react-query'
import { EyeIcon, Loader2Icon, UploadIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type ChangeEvent, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { profileApi, profileKeys, profileQueries } from '@/lib/api/profile'
import { type BaseCvImport, type ProfileDocument } from '@/lib/api/types'
import { applyBaseCvImport, BASE_CV_MAX_BYTES, baseCvFileKind } from '@/lib/profile/base-cv'
import { asArray, asRecord, asText } from '@/lib/profile/paths'
import { useDocument, useForm } from './form-context'
import { MasterCvButton } from './master-cv-button'

/**
 * The base CV's tools above its fields (D-162, D-176, D-179): a `.tex` or a PDF read into the
 * structure (shown first, then put into the form: nothing is saved until Save), the PDF of the
 * saved base CV, and its preview as text.
 */
export function BaseCvTools({ saved, dirty }: { saved: boolean; dirty: boolean }) {
    const t = useTranslations('profile.baseCv')
    const id = useId()
    const input = useRef<HTMLInputElement>(null)
    const { readOnly } = useForm()
    const [problem, setProblem] = useState<string | null>(null)
    const [result, setResult] = useState<{
        name: string
        value: BaseCvImport
    } | null>(null)
    const [preview, setPreview] = useState(false)

    const read = useMutation({
        mutationKey: [
            ...profileKeys.all,
            'base-cv-import',
        ],
        mutationFn: (file: File) => profileApi.importBaseCv(browserApi, file, file.name),
        retry: false,
        onSuccess: (value, file) => {
            setProblem(null)
            setResult({
                name: file.name,
                value,
            })
        },
        onError: error =>
            setProblem(
                isApiError(error) && error.status === 413
                    ? t('errors.tooLarge')
                    : isApiError(error) && (error.status === 422 || error.status === 400)
                      ? t('errors.unreadable', {
                            details: error.details.map(issue => issue.message).join('; ') || error.message,
                        })
                      : t('errors.failed'),
            ),
    })

    const onFile = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        if (!baseCvFileKind(file.name)) return setProblem(t('errors.kind'))
        if (file.size > BASE_CV_MAX_BYTES) return setProblem(t('errors.tooLarge'))
        setResult(null)
        setProblem(null)
        read.mutate(file)
    }

    return (
        <div className="grid gap-4 border border-foreground p-4">
            <div className="flex flex-wrap items-center gap-2">
                <input
                    ref={input}
                    id={`${id}-file`}
                    type="file"
                    accept=".tex,.pdf,application/pdf,application/x-tex,text/x-tex"
                    // Opened by the button below; out of the tab order and the accessibility tree.
                    className="hidden"
                    aria-label={t('upload')}
                    onChange={onFile}
                />
                <Button
                    type="button"
                    size="sm"
                    disabled={readOnly || read.isPending}
                    aria-busy={read.isPending || undefined}
                    aria-describedby={`${id}-help`}
                    onClick={() => input.current?.click()}
                    className="h-11"
                >
                    {read.isPending ? (
                        <Loader2Icon
                            aria-hidden="true"
                            className="animate-spin motion-reduce:animate-none"
                        />
                    ) : (
                        <UploadIcon aria-hidden="true" />
                    )}
                    {t('upload')}
                </Button>
                <MasterCvButton
                    disabled={!saved}
                    unsaved={dirty}
                />
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!saved}
                    aria-expanded={preview}
                    aria-controls={`${id}-preview`}
                    onClick={() => setPreview(value => !value)}
                    className="h-11"
                >
                    <EyeIcon aria-hidden="true" />
                    {preview ? t('preview.hide') : t('preview.show')}
                </Button>
            </div>
            <p
                id={`${id}-help`}
                className="text-xs text-muted-foreground"
            >
                {t('uploadHelp')}
            </p>
            {problem && (
                <p
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {problem}
                </p>
            )}
            {result && (
                <ImportReview
                    name={result.name}
                    value={result.value}
                    onDone={() => setResult(null)}
                />
            )}
            <div id={`${id}-preview`}>{preview && saved && <Preview dirty={dirty} />}</div>
        </div>
    )
}

/** What the file gave, before it goes into the form: warnings, cases found, cases proposed (each to take or not). */
function ImportReview({ name, value, onDone }: { name: string; value: BaseCvImport; onDone: () => void }) {
    const t = useTranslations('profile.baseCv.review')
    const document = useDocument()
    const { dispatch } = useForm()
    const id = useId()
    const [taken, setTaken] = useState<ReadonlySet<string>>(() => new Set(value.cases.proposed.map(item => item.id)))
    const companyOf = (employmentId: string) => {
        const company = asRecord(
            asRecord(asArray(document.employments).find(item => asRecord(item).id === employmentId)).company,
        )
        return asText(company.name) || employmentId
    }
    const differ = value.cases.matched.filter(item => !item.sameText).length
    const bullets = value.cases.matched.reduce((sum, item) => sum + item.bulletsMatched.length, 0)
    const apply = () => {
        dispatch({
            type: 'replace',
            document: applyBaseCvImport(document as ProfileDocument, value, taken),
        })
        toast.success(t('applied'))
        onDone()
    }
    return (
        <section
            aria-labelledby={`${id}-title`}
            className="grid gap-4 border border-line bg-secondary/40 p-4"
        >
            <div className="grid gap-1">
                <h3
                    id={`${id}-title`}
                    className="label text-foreground"
                >
                    {t('title', {
                        name,
                    })}
                </h3>
                <p className="text-sm text-soft">
                    {t('summary', {
                        employments: value.baseCv.employments.length,
                        rows: value.baseCv.skillRows.length,
                    })}
                </p>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="grid gap-0.5">
                    <dt className="label text-muted-foreground">{t('titleLabel')}</dt>
                    <dd>{value.baseCv.title || '—'}</dd>
                </div>
                <div className="grid gap-0.5">
                    <dt className="label text-muted-foreground">{t('matched')}</dt>
                    <dd>
                        {t('matchedValue', {
                            cases: value.cases.matched.length,
                            bullets,
                        })}
                        {differ > 0 && (
                            <span className="block text-xs text-muted-foreground">
                                {t('differ', {
                                    count: differ,
                                })}
                            </span>
                        )}
                    </dd>
                </div>
            </dl>
            {value.warnings.length > 0 && (
                <div className="grid gap-1">
                    <h4 className="label text-warn">{t('warnings')}</h4>
                    <ul className="grid list-disc gap-0.5 pl-5 text-sm text-soft">
                        {value.warnings.map(warning => (
                            <li key={warning}>{warning}</li>
                        ))}
                    </ul>
                </div>
            )}
            {value.cases.proposed.length > 0 && (
                <fieldset className="grid gap-2">
                    <legend className="label mb-1 text-muted-foreground">
                        {t('proposed', {
                            count: value.cases.proposed.length,
                        })}
                    </legend>
                    <p className="text-xs text-muted-foreground">{t('proposedHelp')}</p>
                    <ul className="grid border border-line">
                        {value.cases.proposed.map(item => (
                            <li
                                key={item.id}
                                className="border-t border-line first:border-t-0"
                            >
                                <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={taken.has(item.id)}
                                        onChange={() =>
                                            setTaken(previous => {
                                                const next = new Set(previous)
                                                if (next.has(item.id)) next.delete(item.id)
                                                else next.add(item.id)
                                                return next
                                            })
                                        }
                                        className="mt-0.5 size-4 shrink-0 accent-foreground"
                                    />
                                    <span className="grid gap-0.5">
                                        <span>{item.title}</span>
                                        <span className="text-xs text-muted-foreground">
                                            {companyOf(item.employmentId)}
                                        </span>
                                    </span>
                                </label>
                            </li>
                        ))}
                    </ul>
                </fieldset>
            )}
            <div className="flex flex-wrap gap-2">
                <Button
                    type="button"
                    size="sm"
                    onClick={apply}
                    className="h-11"
                >
                    {t('apply')}
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onDone}
                    className="h-11"
                >
                    {t('cancel')}
                </Button>
            </div>
        </section>
    )
}

/** The saved base CV as the PDF prints it, in text: what the preview route answers. */
function Preview({ dirty }: { dirty: boolean }) {
    const t = useTranslations('profile.baseCv.preview')
    const preview = useQuery(profileQueries.baseCvPreview(browserApi))
    if (preview.isPending)
        return (
            <p
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
            >
                <Loader2Icon
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                />
                {t('loading')}
            </p>
        )
    if (preview.isError)
        return (
            <div
                role="alert"
                className="flex flex-wrap items-center gap-3 text-sm text-destructive"
            >
                {t('failed')}
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => preview.refetch()}
                    className="h-11"
                >
                    {t('retry')}
                </Button>
            </div>
        )
    const cv = preview.data
    return (
        <section
            aria-label={t('label')}
            className="grid gap-4 border border-line p-4"
        >
            <p className="label text-muted-foreground">
                {t('of', {
                    version: cv.version,
                })}
                {dirty && ` · ${t('unsaved')}`}
            </p>
            {cv.selection === 'profile' && <p className="text-xs text-muted-foreground">{t('fallback')}</p>}
            {cv.issues.length > 0 && (
                <ul
                    aria-label={t('issues')}
                    className="grid gap-0.5 text-xs text-destructive"
                >
                    {cv.issues.map(issue => (
                        <li key={`${issue.path} ${issue.message}`}>
                            <span translate="no">{issue.path}</span>: {issue.message}
                        </li>
                    ))}
                </ul>
            )}
            <div className="grid gap-1">
                <p className="display text-2xl">{cv.title}</p>
                {cv.stackLine && <p className="text-sm text-soft">{cv.stackLine}</p>}
            </div>
            {cv.summary.map(paragraph => (
                <p
                    key={paragraph}
                    className="text-sm"
                >
                    {paragraph}
                </p>
            ))}
            {cv.employments.map(employment => (
                <div
                    key={employment.employmentId}
                    className="grid gap-1.5"
                >
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span>
                            <span className="font-bold">{employment.title}</span>
                            {employment.company && ` · ${employment.company}`}
                        </span>
                        <span className="label text-muted-foreground">
                            {[
                                employment.dates,
                                employment.location,
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                    </p>
                    {employment.description && (
                        <p className="text-xs text-muted-foreground">{employment.description}</p>
                    )}
                    <ul className="grid list-disc gap-1 pl-5 text-sm text-soft">
                        {employment.bullets.map(bullet => (
                            <li key={`${bullet.caseId ?? 'fixed'} ${bullet.text}`}>
                                {bullet.text}
                                {bullet.caseId === null && (
                                    <Badge
                                        variant="ghost"
                                        className="ml-2"
                                    >
                                        {t('fixed')}
                                    </Badge>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
            {cv.skillRows.length > 0 && (
                <dl className="grid gap-1 text-sm">
                    {cv.skillRows.map(row => (
                        <div
                            key={row.label}
                            className="flex flex-wrap gap-x-2"
                        >
                            <dt className="font-bold">{row.label}:</dt>
                            <dd className="text-soft">{row.items.join(', ')}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </section>
    )
}
