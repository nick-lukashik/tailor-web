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
import { Skeleton } from '@nick-lukashik/ui/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useReducer, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { profileApi, profileKeys, profileQueries } from '@/lib/api/profile'
import { type Profile, type ProfileDocument, type ProfileVersion } from '@/lib/api/types'
import { changedSections } from '@/lib/profile/diff'
import { blankDocument, cvRulesDefaults, isSection, type Section } from '@/lib/profile/document'
import { downloadDocument } from '@/lib/profile/download'
import { issueText } from '@/lib/profile/issue-text'
import { countBySection, documentIssues, sectionOf } from '@/lib/profile/issues'
import { editorReducer, fieldId, initialState } from './editor-state'
import { DocumentProvider, FormProvider } from './form-context'
import { ImportDialog } from './import-dialog'
import { MasterCvButton } from './master-cv-button'
import { Problems } from './problems'
import { SaveBar } from './save-bar'
import { SectionForm } from './section-form'
import { SectionNav } from './section-nav'
import { VersionsSheet } from './versions-sheet'

const noop = () => () => {}

/** The section lives in the address (`?section=cases`): a reload, Back and a shared link keep it. */
const SECTION_PARAM = 'section'
/** One case by its id (`?section=cases&case=c1`): a match links to the cases that cover a requirement. */
export const CASE_PARAM = 'case'
/** A field asked for by the address (a missing fact of a pack): `?field=applicationFacts.salary`. */
export const FIELD_PARAM = 'field'
function sectionInAddress(): Section {
    const value = new URLSearchParams(window.location.search).get(SECTION_PARAM)
    return isSection(value) ? value : 'person'
}
function writeSection(section: Section, how: 'push' | 'replace') {
    const url = new URL(window.location.href)
    if (url.searchParams.get(SECTION_PARAM) === section) return
    url.searchParams.set(SECTION_PARAM, section)
    if (how === 'push') window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
}

/**
 * The Profile screen. The profile comes from the server render through the query
 * cache; once it is here the editor owns the document. The form itself is rendered
 * in the browser only: the kit's switches render a `style` attribute on the server,
 * which the CSP refuses.
 */
export function ProfileScreen() {
    const t = useTranslations('profile')
    const hydrated = useSyncExternalStore(
        noop,
        () => true,
        () => false,
    )
    const profile = useQuery(profileQueries.current(browserApi))
    // Before the first save the form starts from a blank document with the backend's CV rules.
    const schema = useQuery({
        ...profileQueries.schema(browserApi),
        enabled: profile.data === null,
    })
    const waiting = profile.isPending || (profile.data === null && schema.isPending)

    return (
        <div className="flex min-h-full flex-1 flex-col">
            {!hydrated || waiting ? (
                <div
                    role="status"
                    aria-label={t('loading')}
                    className="wrap grid flex-1 content-start gap-8 py-8 lg:grid-cols-[17rem_minmax(0,1fr)]"
                >
                    <Skeleton className="hidden h-[36rem] lg:block" />
                    <div className="grid content-start gap-5">
                        <Skeleton className="h-10 w-64" />
                        <Skeleton className="h-11" />
                        <Skeleton className="h-11" />
                        <Skeleton className="h-40" />
                    </div>
                </div>
            ) : profile.isError ? (
                <div
                    role="alert"
                    className="wrap grid flex-1 content-start justify-items-start gap-4 py-10"
                >
                    <h2 className="display text-4xl">{t('loadFailed.title')}</h2>
                    <p className="max-w-xl text-soft">{t('loadFailed.body')}</p>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={profile.isFetching}
                        onClick={() => profile.refetch()}
                    >
                        {t('loadFailed.retry')}
                    </Button>
                </div>
            ) : (
                <ProfileEditor
                    initial={profile.data}
                    blank={blankDocument(schema.data === undefined ? undefined : cvRulesDefaults(schema.data))}
                />
            )}
        </div>
    )
}

function ProfileEditor({ initial, blank }: { initial: Profile | null; blank: ProfileDocument }) {
    const t = useTranslations('profile')
    const format = useFormatter()
    const queryClient = useQueryClient()
    const [state, dispatch] = useReducer(editorReducer, initial, base =>
        initialState({
            base,
            blank,
            section: sectionInAddress(),
        }),
    )
    /** A saved version on show instead of the form's document. */
    const [viewing, setViewing] = useState<ProfileVersion | null>(null)
    const [opening, setOpening] = useState<number | null>(null)
    const [versionsOpen, setVersionsOpen] = useState(false)
    const [importOpen, setImportOpen] = useState(false)
    const [discardOpen, setDiscardOpen] = useState(false)
    /** The version the backend holds now, when a save was refused because of it. */
    const [conflict, setConflict] = useState<{
        current: number | null
    } | null>(null)

    const { base, draft, issues } = state
    const saved = base?.document ?? null
    const changed = saved ? changedSections(draft, saved) : changedSections(draft, state.blank)
    const dirty = changed.length > 0
    const shown = viewing?.document ?? draft

    // Leaving with unsaved changes: the browser asks first.
    useEffect(() => {
        if (!dirty) return
        const warn = (event: BeforeUnloadEvent) => event.preventDefault()
        window.addEventListener('beforeunload', warn)
        return () => window.removeEventListener('beforeunload', warn)
    }, [
        dirty,
    ])

    // Back and Forward walk the sections.
    useEffect(() => {
        const follow = () =>
            dispatch({
                type: 'section',
                section: sectionInAddress(),
            })
        window.addEventListener('popstate', follow)
        return () => window.removeEventListener('popstate', follow)
    }, [])

    // A case or a field asked for by the address (a link from a match or a pack): opened and
    // brought into view once.
    const openCaseInAddress = useEffectEvent(() => {
        const params = new URLSearchParams(window.location.search)
        const caseId = params.get(CASE_PARAM)
        const field = params.get(FIELD_PARAM)
        if (caseId) {
            const index = draft.cases.findIndex(item => item.id === caseId)
            if (index < 0) return
            writeSection('cases', 'replace')
            dispatch({
                type: 'reveal',
                path: `cases.${index}.title`,
            })
        } else if (field && /^[A-Za-z][\w.]*$/.test(field) && isSection(field.split('.')[0] ?? '')) {
            writeSection(field.split('.')[0] as Section, 'replace')
            dispatch({
                type: 'reveal',
                path: field,
            })
        }
    })
    useEffect(() => openCaseInAddress(), [])

    // A field asked for (the first refused one, or one picked from the list of problems):
    // its section and the items around it are open by now.
    const focus = state.focus
    useEffect(() => {
        if (!focus) return
        let path = focus.path
        let element = document.getElementById(fieldId(path))
        // An issue may sit on something that has no control of its own: the nearest one above it.
        while (!element && path.includes('.')) {
            path = path.slice(0, path.lastIndexOf('.'))
            element = document.getElementById(fieldId(path))
        }
        element ??= document.getElementById('section-title')
        element?.scrollIntoView({
            block: 'center',
        })
        // `focusVisible`: a button reached from a link shows its ring too, not only a text field.
        element?.focus({
            preventScroll: true,
            focusVisible: true,
        } as FocusOptions)
    }, [
        focus,
    ])

    /** A message of the backend in the reader's language, by its code and shape where known; else as it came. */
    const say = (message: string, code?: string) => {
        const known = issueText(message, code)
        return known ? t(`issues.${known.kind}`, known.values as never) : message
    }
    /** Opens the way to a field and focuses it; the address follows its section. */
    const show = (path: string) => {
        dispatch({
            type: 'reveal',
            path,
        })
        const section = sectionOf(path)
        if (section) writeSection(section, 'replace')
    }

    const save = useMutation({
        mutationKey: [
            ...profileKeys.all,
            'save',
        ],
        mutationFn: async (document: ProfileDocument) => {
            const result = await profileApi.save(browserApi, document, base?.version ?? 0)
            // As stored: every default filled in. If this read fails, what was sent stands in for it.
            const stored = await profileApi.find(browserApi).catch(() => null)
            const next: Profile =
                stored && stored.version === result.version
                    ? stored
                    : {
                          version: result.version,
                          updatedAt: result.updatedAt,
                          document,
                      }
            return {
                next,
                document,
            }
        },
        retry: false,
        onSuccess: ({ next, document }) => {
            queryClient.setQueryData(profileKeys.current(), next)
            void queryClient.invalidateQueries({
                queryKey: profileKeys.versions(),
            })
            // The base CV's preview is of the saved profile.
            queryClient.removeQueries({
                queryKey: profileKeys.baseCvPreview(),
            })
            dispatch({
                type: 'saved',
                base: next,
                submitted: document,
            })
            toast.success(
                t('save.saved', {
                    version: next.version,
                }),
            )
        },
        onError: error => {
            if (!isApiError(error)) {
                toast.error(t('save.failed'))
                return
            }
            if (error.status === 409) {
                const current = (
                    error.body as
                        | {
                              currentVersion?: unknown
                          }
                        | undefined
                )?.currentVersion
                setConflict({
                    current: typeof current === 'number' ? current : null,
                })
                return
            }
            if (error.status === 413) {
                toast.error(t('save.tooLarge'))
                return
            }
            if (error.status === 401 || error.status === 404 || error.status === 403) {
                toast.error(t('save.signedOut'))
                return
            }
            if (error.code === 'VALIDATION_FAILED') {
                const refused = (
                    error.details.length
                        ? documentIssues(error.details)
                        : [
                              {
                                  path: '',
                                  message: error.message,
                              },
                          ]
                ).map(issue => ({
                    ...issue,
                    message: say(issue.message, issue.code),
                }))
                dispatch({
                    type: 'issues',
                    issues: refused,
                })
                const first = refused.find(issue => issue.path !== '')
                if (first) show(first.path)
                toast.error(
                    t('save.problems', {
                        count: refused.length,
                    }),
                )
                return
            }
            toast.error(t('save.failed'))
        },
    })

    const reload = useMutation({
        mutationKey: [
            ...profileKeys.all,
            'reload',
        ],
        mutationFn: () => profileApi.find(browserApi),
        retry: false,
        onSuccess: next => {
            queryClient.setQueryData(profileKeys.current(), next)
            void queryClient.invalidateQueries({
                queryKey: profileKeys.versions(),
            })
            dispatch({
                type: 'reset',
                base: next,
            })
            setConflict(null)
        },
        onError: () => toast.error(t('conflict.reloadFailed')),
    })

    // Ctrl+S / ⌘S saves from anywhere in the form, as in an editor.
    const canSave = !viewing && !save.isPending && (dirty || base === null)
    const saveNow = useEffectEvent(() => {
        if (canSave) save.mutate(draft)
    })
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
                event.preventDefault()
                saveNow()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    const openVersion = async (version: number) => {
        setOpening(version)
        try {
            setViewing(await queryClient.query(profileQueries.version(browserApi, version)))
            setVersionsOpen(false)
        } catch {
            toast.error(
                t('versions.openFailed', {
                    version,
                }),
            )
        } finally {
            setOpening(null)
        }
    }

    const exportJson = () => {
        const name = downloadDocument(shown, viewing?.version ?? base?.version ?? null)
        toast.success(
            t('export.done', {
                name,
            }),
        )
    }

    const choose = (section: Section) => {
        dispatch({
            type: 'section',
            section,
        })
        writeSection(section, 'push')
        window.scrollTo({
            top: 0,
        })
    }

    const action = 'h-11'
    return (
        <>
            <div className="wrap grid flex-1 content-start gap-7 py-8">
                <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
                    <div className="grid gap-2">
                        <h1 className="display text-5xl">{t('heading')}</h1>
                        <p className="text-sm text-muted-foreground">{t('lead')}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setVersionsOpen(true)}
                            className={action}
                        >
                            {t('versions.open')}
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={viewing !== null}
                            onClick={() => setImportOpen(true)}
                            className={action}
                        >
                            {t('import.open')}
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={exportJson}
                            className={action}
                        >
                            {t('export.button')}
                        </Button>
                        <MasterCvButton
                            disabled={base === null}
                            unsaved={dirty}
                        />
                    </div>
                </header>

                {viewing && (
                    <section
                        aria-label={t('versions.title')}
                        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-signal p-4"
                    >
                        <div className="grid gap-1">
                            <p className="text-sm font-bold">
                                {t('versions.viewing', {
                                    version: viewing.version,
                                    date: format.dateTime(new Date(viewing.createdAt), {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    }),
                                })}
                            </p>
                            <p className="text-xs text-muted-foreground">{t('versions.viewingLead')}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setViewing(null)}
                                className={action}
                            >
                                {t('versions.back')}
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                    dispatch({
                                        type: 'replace',
                                        document: viewing.document,
                                    })
                                    toast.success(
                                        t('versions.restored', {
                                            version: viewing.version,
                                        }),
                                    )
                                    setViewing(null)
                                }}
                                className={action}
                            >
                                {t('versions.restore')}
                            </Button>
                        </div>
                    </section>
                )}

                {base === null && !viewing && (
                    <section
                        aria-label={t('empty.title')}
                        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-dashed border-line p-4"
                    >
                        <div className="grid gap-1">
                            <p className="text-sm font-bold">{t('empty.title')}</p>
                            <p className="text-xs text-muted-foreground">{t('empty.body')}</p>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setImportOpen(true)}
                            className={action}
                        >
                            {t('import.open')}
                        </Button>
                    </section>
                )}

                <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
                    <SectionNav
                        document={shown}
                        current={state.section}
                        problems={viewing ? {} : countBySection(issues)}
                        changed={viewing ? [] : changed}
                        onChoose={choose}
                    />
                    <div className="grid min-w-0 content-start gap-6 pb-10">
                        {!viewing && (
                            <Problems
                                issues={issues}
                                section={state.section}
                                onShow={show}
                                onSection={choose}
                            />
                        )}
                        <FormProvider
                            value={{
                                dispatch,
                                issues: viewing ? [] : issues,
                                open: state.open,
                                readOnly: viewing !== null,
                            }}
                        >
                            <DocumentProvider value={shown}>
                                {/* A saved version cannot be edited: every control inside is off. */}
                                <fieldset
                                    disabled={viewing !== null}
                                    className="min-w-0"
                                >
                                    <SectionForm
                                        section={state.section}
                                        document={shown}
                                        saved={base !== null}
                                        dirty={dirty}
                                    />
                                </fieldset>
                            </DocumentProvider>
                        </FormProvider>
                    </div>
                </div>
            </div>

            {!viewing && (
                <SaveBar
                    base={base}
                    changed={changed}
                    saving={save.isPending}
                    problems={issues.length}
                    onSave={() => save.mutate(draft)}
                    onDiscard={() => setDiscardOpen(true)}
                />
            )}

            <VersionsSheet
                open={versionsOpen}
                onOpenChange={setVersionsOpen}
                currentVersion={base?.version ?? null}
                opening={opening}
                onChoose={openVersion}
            />
            <ImportDialog
                open={importOpen}
                onOpenChange={setImportOpen}
                current={draft}
                onApply={plan => {
                    dispatch({
                        type: 'replace',
                        document: plan.document,
                    })
                    toast.success(
                        t('import.applied', {
                            count: plan.changed,
                        }),
                    )
                }}
            />

            <Dialog
                open={discardOpen}
                onOpenChange={setDiscardOpen}
            >
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>{t('save.discardTitle')}</DialogTitle>
                        <DialogDescription>{t('save.discardBody')}</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDiscardOpen(false)}
                            className={action}
                        >
                            {t('save.keepEditing')}
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => {
                                dispatch({
                                    type: 'reset',
                                    base,
                                })
                                setDiscardOpen(false)
                            }}
                            className={action}
                        >
                            {t('save.discardConfirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={conflict !== null}
                onOpenChange={open => {
                    if (!open) setConflict(null)
                }}
            >
                <DialogContent
                    showCloseButton={false}
                    className="sm:max-w-3xl"
                >
                    <DialogHeader>
                        <DialogTitle>{t('conflict.title')}</DialogTitle>
                        <DialogDescription>{t('conflict.body')}</DialogDescription>
                    </DialogHeader>
                    {conflict?.current != null && base && (
                        <p className="text-sm font-bold">
                            {t('conflict.versions', {
                                current: conflict.current,
                                base: base.version,
                            })}
                        </p>
                    )}
                    <p className="text-xs text-warn">{t('conflict.reloadHint')}</p>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConflict(null)}
                            className={action}
                        >
                            {t('conflict.close')}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={exportJson}
                            className={action}
                        >
                            {t('conflict.export')}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            disabled={reload.isPending}
                            onClick={() => reload.mutate()}
                            className={action}
                        >
                            {t('conflict.reload')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
