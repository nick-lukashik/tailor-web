import { type ApplicationStatus, type RebuildPart, type RebuildResult, type Stale } from '@/lib/api/types'

/** The parts of an application in the order they are built: each is made from the one before. */
export const REBUILD_PARTS = [
    'vacancy',
    'match',
    'cv',
    'materials',
] as const satisfies readonly RebuildPart[]

/** Sent or later: the gateway never builds these anew (D-175), so the page offers no rebuild. */
export const SENT_STATUSES = [
    'applied',
    'hr',
    'tech',
    'final',
    'offer',
    'rejected',
    'ghosted',
] as const satisfies readonly ApplicationStatus[]

export const isSent = (status: ApplicationStatus) => (SENT_STATUSES as readonly string[]).includes(status)

/** The parts built by older rules than today's, in build order; none when unknown. */
export const staleParts = (stale: Stale | null | undefined): RebuildPart[] =>
    stale ? REBUILD_PARTS.filter(part => stale[part]) : []

/** Whether the rows can be built anew from here: not sent, and something of them is stale. */
export const rebuildable = (row: { status: ApplicationStatus; stale: Stale | null }) =>
    !isSent(row.status) && staleParts(row.stale).length > 0

/** The gateway takes this many applications per rebuild. */
export const REBUILD_BATCH = 100

/** Ids in batches the gateway takes. */
export function batches<T>(items: T[], size = REBUILD_BATCH): T[][] {
    const out: T[][] = []
    for (let start = 0; start < items.length; start += size) out.push(items.slice(start, start + size))
    return out
}

export type RebuildSummary = {
    /** Applications with something started now. */
    started: number
    /** Applications with parts waiting for a part started now. */
    later: number
    skipped: Record<RebuildResult['skipped'][number]['reason'], number>
    /** Parts that could not be started. */
    failed: number
}

/** Several answers (one per batch) as one count each. */
export function summarize(results: RebuildResult[]): RebuildSummary {
    const summary: RebuildSummary = {
        started: 0,
        later: 0,
        skipped: {
            sent: 0,
            not_stale: 0,
            no_vacancy: 0,
        },
        failed: 0,
    }
    for (const result of results) {
        summary.started += result.started.filter(item => item.parts.length > 0).length
        summary.later += result.later.length
        for (const item of result.skipped) summary.skipped[item.reason] += 1
        summary.failed += result.failed.length
    }
    return summary
}
