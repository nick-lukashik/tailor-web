'use client'

import { Button } from '@nick-lukashik/ui/button'
import { useMutation } from '@tanstack/react-query'
import { DownloadIcon, Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api/errors'
import { MASTER_CV_PATH, profileKeys } from '@/lib/api/profile'
import { downloadBlob, fileNameOf } from '@/lib/profile/download'

/** Above the /api proxy's 70 s for this route, so its 504 arrives first. */
const TIMEOUT_MS = 75_000

/**
 * The master CV: the backend builds the saved profile into a PDF (no vacancy, up to
 * about a minute) and the browser saves it under the name the backend gives it.
 */
export function MasterCvButton({ disabled, unsaved }: { disabled: boolean; unsaved: boolean }) {
    const t = useTranslations('profile.masterCv')
    const build = useMutation({
        mutationKey: [
            ...profileKeys.all,
            'master-cv',
        ],
        // A PDF, not JSON: the typed client does not fit, the path is still this origin's /api.
        mutationFn: async () => {
            let response: Response
            try {
                response = await fetch(MASTER_CV_PATH, {
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                    cache: 'no-store',
                })
            } catch (error) {
                throw new ApiError(0, 'UNAVAILABLE', String(error))
            }
            if (!response.ok) throw new ApiError(response.status, 'INTERNAL', `HTTP ${response.status}`)
            const name = fileNameOf(response.headers.get('content-disposition'), 'master-cv.pdf')
            downloadBlob(await response.blob(), name)
            return name
        },
        retry: false,
        onSuccess: name =>
            toast.success(
                t('done', {
                    name,
                }),
            ),
        onError: error =>
            toast.error(
                error.status === 404
                    ? t('noProfile')
                    : error.status === 503 || error.status === 429
                      ? t('busy')
                      : error.status === 422
                        ? t('unprocessable')
                        : t('failed'),
            ),
    })
    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || build.isPending}
            aria-busy={build.isPending || undefined}
            onClick={() => build.mutate()}
            title={unsaved ? t('unsavedHint') : t('hint')}
            className="h-11"
        >
            {build.isPending ? (
                <Loader2Icon
                    aria-hidden="true"
                    className="animate-spin motion-reduce:animate-none"
                />
            ) : (
                <DownloadIcon aria-hidden="true" />
            )}
            {t('button')}
            {build.isPending && <span className="sr-only">{t('building')}</span>}
        </Button>
    )
}
