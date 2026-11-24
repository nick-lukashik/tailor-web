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
import { useEffect, useReducer, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { browserApi } from '@/lib/api/browser'
import { isApiError } from '@/lib/api/errors'
import { profileApi, profileKeys, profileQueries } from '@/lib/api/profile'
import { type Profile, type ProfileDocument, type ProfileVersion } from '@/lib/api/types'
import { changedSections } from '@/lib/profile/diff'
import { blankDocument, type Section } from '@/lib/profile/document'
import { downloadDocument } from '@/lib/profile/download'
import { countBySection, documentIssues } from '@/lib/profile/issues'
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

    return (
        <div className="flex min-h-full flex-1 flex-col">
            {!hydrated || profile.isPending ? (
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
                <ProfileEditor initial={profile.data} />
            )}
        </div>
    )
}

function ProfileEditor({ initial }: { initial: Profile | null }) {
    const t = useTranslations('profile')
    const format = useFormatter()
    const queryClient = useQueryClient()
    const [state, dispatch] = useReducer(editorReducer, initial, initialState)
    /** A saved version on show instead of the form's document. */
    const [viewing, setViewing] = useState<ProfileVersion | null>(null)
    const [opening, setOpening] = useState<number | null>(null)
    const [versionsOpen, setVersionsOpen] = useState(false)
    const [importOpen, setImportOpen] = useState(false)
    const [discardOpen, setDiscardOpen] = useState(false)
    const [conflict, setConflict] = useState(false)

    const { base, draft, issues } = state
    const saved = base?.document ?? null
    const changed = saved ? changedSections(draft, saved) : changedSections(draft, blankDocument())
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
        element?.focus({
            preventScroll: true,
        })
    }, [
        focus,
    ])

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
                setConflict(true)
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
                const refused = error.details.length
                    ? documentIssues(error.details)
                    : [
                          {
                              path: '',
                              message: error.message,
                          },
                      ]
                dispatch({
                    type: 'issues',
                    issues: refused,
                })
                const first = refused.find(issue => issue.path !== '')
                if (first)
                    dispatch({
                        type: 'reveal',
                        path: first.path,
                    })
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
            setConflict(false)
        },
        onError: () => toast.error(t('conflict.reloadFailed')),
    })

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
                                onShow={path =>
                                    dispatch({
                                        type: 'reveal',
                                        path,
                                    })
                                }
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
                open={conflict}
                onOpenChange={setConflict}
            >
                <DialogContent
                    showCloseButton={false}
                    className="sm:max-w-xl"
                >
                    <DialogHeader>
                        <DialogTitle>{t('conflict.title')}</DialogTitle>
                        <DialogDescription>{t('conflict.body')}</DialogDescription>
                    </DialogHeader>
                    <p className="text-xs text-warn">{t('conflict.reloadHint')}</p>
                    <DialogFooter className="sm:flex-wrap">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConflict(false)}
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
