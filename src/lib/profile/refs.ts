import { type ProfileDocument } from '@/lib/api/types'
import { asArray, asRecord } from './paths'

const ids = (items: unknown) => asArray(items).map(item => asRecord(item).id)

/**
 * Cases point at an employment (and one of its projects) by id. When such an id is
 * edited, the cases follow it, so a rename does not orphan them. Only while the old
 * id names one entry and the new one names none: otherwise two entries would merge.
 */
export function followEmploymentId(document: ProfileDocument, index: number, next: string): ProfileDocument {
    const all = ids(document.employments)
    const previous = all[index]
    if (typeof previous !== 'string' || previous === '' || previous === next) return document
    if (all.filter(id => id === previous).length !== 1 || all.includes(next)) return document
    let touched = false
    const cases = asArray(document.cases).map(item => {
        if (asRecord(item).employmentId !== previous) return item
        touched = true
        return {
            ...asRecord(item),
            employmentId: next,
        }
    })
    return touched
        ? {
              ...document,
              cases: cases as ProfileDocument['cases'],
          }
        : document
}

/** The same for a project of an employment: the cases of that employment follow the project's id. */
export function followProjectId(
    document: ProfileDocument,
    employmentIndex: number,
    projectIndex: number,
    next: string,
): ProfileDocument {
    const employment = asRecord(asArray(document.employments)[employmentIndex])
    const all = ids(employment.projects)
    const previous = all[projectIndex]
    if (typeof previous !== 'string' || previous === '' || previous === next) return document
    if (all.filter(id => id === previous).length !== 1 || all.includes(next)) return document
    let touched = false
    const cases = asArray(document.cases).map(item => {
        const record = asRecord(item)
        if (record.employmentId !== employment.id || record.projectId !== previous) return item
        touched = true
        return {
            ...record,
            projectId: next,
        }
    })
    return touched
        ? {
              ...document,
              cases: cases as ProfileDocument['cases'],
          }
        : document
}
