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
    /** Parts that start once a part started now is done, grouped by what they wait for. */
    later: {
        parts: RebuildPart[]
        after: RebuildPart[]
        count: number
    }[]
    skipped: Record<RebuildResult['skipped'][number]['reason'], number>
    /** Parts that could not be started, grouped by part and the service's error code. */
    failed: {
        part: RebuildPart
        code: string
        count: number
    }[]
}

const inOrder = (parts: RebuildPart[]) => REBUILD_PARTS.filter(part => parts.includes(part))

/** Several answers (one per batch) as one count each. */
export function summarize(results: RebuildResult[]): RebuildSummary {
    const summary: RebuildSummary = {
        started: 0,
        later: [],
        skipped: {
            sent: 0,
            not_stale: 0,
            no_vacancy: 0,
        },
        failed: [],
    }
    for (const result of results) {
        summary.started += result.started.filter(item => item.parts.length > 0).length
        for (const item of result.later) {
            const parts = inOrder(item.parts)
            const after = inOrder(item.after)
            const same = summary.later.find(
                group => group.parts.join() === parts.join() && group.after.join() === after.join(),
            )
            if (same) same.count += 1
            else
                summary.later.push({
                    parts,
                    after,
                    count: 1,
                })
        }
        for (const item of result.skipped) summary.skipped[item.reason] += 1
        for (const item of result.failed) {
            const same = summary.failed.find(group => group.part === item.part && group.code === item.code)
            if (same) same.count += 1
            else
                summary.failed.push({
                    part: item.part,
                    code: item.code,
                    count: 1,
                })
        }
    }
    return summary
}
