'use client'

import { Badge } from '@nick-lukashik/ui/badge'
import { useFormatter, useTranslations } from 'next-intl'
import { type CvReport as Report } from '@/lib/api/types'
import { useProfileNames } from './profile-names'

/**
 * How a version was checked and fitted: the bullet check (every bullet read against its case;
 * a flagged one rewritten, or printed as the case's own text) and the fit (builds, spare cases
 * added to fill the last page, how full it is).
 */
export function CvReport({ report }: { report: Report }) {
    const t = useTranslations('pool.cv.report')
    const format = useFormatter()
    const { cases } = useProfileNames()
    const { check, fit } = report
    const caseName = (caseId: string) => cases.get(caseId)?.title ?? caseId
    return (
        <details className="group border border-line">
            <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span>{t('summary')}</span>
                {check.flagged.length > 0 ? (
                    <Badge variant="warn">
                        {t('flaggedCount', {
                            count: check.flagged.length,
                        })}
                    </Badge>
                ) : (
                    <Badge variant="ok">{t('clear')}</Badge>
                )}
            </summary>
            <div className="grid gap-3 border-t border-line p-4 text-sm">
                <p>
                    {t('check', {
                        checked: check.checked,
                        rounds: check.rounds,
                    })}
                </p>
                {check.flagged.length === 0 ? (
                    <p className="text-muted-foreground">{t('none')}</p>
                ) : (
                    <div className="grid gap-2">
                        <h4 className="label text-muted-foreground">{t('flaggedTitle')}</h4>
                        <ul className="grid gap-2">
                            {check.flagged.map(item => (
                                <li
                                    key={item.caseId}
                                    className="grid gap-1 border-l-2 border-warn pl-3"
                                >
                                    <span className="flex flex-wrap items-center gap-2">
                                        <span className="font-bold">{caseName(item.caseId)}</span>
                                        <span
                                            translate="no"
                                            className="text-xs text-muted-foreground"
                                        >
                                            {item.caseId}
                                        </span>
                                        <Badge variant={item.outcome === 'rewritten' ? 'info' : 'outline'}>
                                            {t(`outcomes.${item.outcome}`)}
                                        </Badge>
                                    </span>
                                    <span className="text-xs text-soft">{item.problems.join('; ')}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
                {fit ? (
                    <div className="grid gap-1">
                        <p>
                            {t('fit', {
                                builds: fit.builds,
                                fill: format.number(fit.lastPageFill, {
                                    style: 'percent',
                                }),
                            })}
                            {fit.nearMiss ? ` ${t('nearMiss')}` : ''}
                        </p>
                        <p className="text-muted-foreground">
                            {fit.extrasAdded.length > 0
                                ? t('extras', {
                                      cases: fit.extrasAdded.map(caseName).join('; '),
                                  })
                                : t('noExtras', {
                                      count: fit.extrasOffered,
                                  })}
                        </p>
                    </div>
                ) : (
                    <p className="text-muted-foreground">{t('noFit')}</p>
                )}
            </div>
        </details>
    )
}
