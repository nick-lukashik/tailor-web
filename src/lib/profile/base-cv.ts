import { type BaseCvImport, type ProfileDocument } from '@/lib/api/types'

/** What the backend reads (D-176): 2 MiB at most. */
export const BASE_CV_MAX_BYTES = 2 * 1024 * 1024

/** A base CV file by its name: a `.tex` (preferred: it keeps the summary's bold) or a PDF. */
export function baseCvFileKind(name: string): 'tex' | 'pdf' | null {
    const lower = name.toLowerCase()
    if (lower.endsWith('.tex')) return 'tex'
    if (lower.endsWith('.pdf')) return 'pdf'
    return null
}

/**
 * The form's document with what a CV file gave (nothing saved): the base CV from the file, the
 * proposed cases the person took added to the cases, and the ones left out dropped from the
 * base CV too (it may name only cases that exist).
 */
export function applyBaseCvImport(
    document: ProfileDocument,
    value: BaseCvImport,
    taken: ReadonlySet<string>,
): ProfileDocument {
    const known = new Set(document.cases.map(item => item.id))
    const added = value.cases.proposed.filter(item => taken.has(item.id) && !known.has(item.id))
    const left = new Set(value.cases.proposed.filter(item => !taken.has(item.id)).map(item => item.id))
    return {
        ...document,
        cases: [
            ...document.cases,
            ...added,
        ],
        baseCv: {
            ...value.baseCv,
            employments: value.baseCv.employments.map(entry => ({
                ...entry,
                caseIds: entry.caseIds.filter(caseId => !left.has(caseId)),
            })),
        },
    }
}
