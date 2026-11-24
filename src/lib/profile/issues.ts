import { type ApiIssue } from '@/lib/api/errors'
import { isSection, type Section } from './document'
import { type IndexMap, isUnder, remapPath, splitPath } from './paths'

/** A problem the backend found in the document, at a dotted path (`""`: the document itself). */
export type Issue = ApiIssue

/**
 * The backend names a refused field from the body of the save, `document.person.email`;
 * the form's paths start at the document. An issue about the body itself keeps its path.
 */
export function documentIssues(details: ApiIssue[]): Issue[] {
    return details.map(issue => {
        if (issue.path === 'document')
            return {
                ...issue,
                path: '',
            }
        return issue.path.startsWith('document.')
            ? {
                  ...issue,
                  path: issue.path.slice('document.'.length),
              }
            : issue
    })
}

/** The section an issue belongs to; null for the document itself or an unknown key. */
export function sectionOf(path: string): Section | null {
    const first = splitPath(path)[0]
    return isSection(first) ? first : null
}

export function countBySection(issues: Issue[]): Partial<Record<Section, number>> {
    const counts: Partial<Record<Section, number>> = {}
    for (const issue of issues) {
        const section = sectionOf(issue.path)
        if (section) counts[section] = (counts[section] ?? 0) + 1
    }
    return counts
}

/** Messages exactly at `path`. */
export const messagesAt = (issues: Issue[], path: string) =>
    issues.filter(issue => issue.path === path).map(issue => issue.message)

/** Whether anything at or under `path` has an issue: a collapsed item shows it. */
export const hasIssueUnder = (issues: Issue[], path: string) => issues.some(issue => isUnder(issue.path, path))

/** An edited field is no longer what the backend refused: its issues (and those under it) go. */
export const withoutIssuesAt = (issues: Issue[], path: string) => {
    const kept = issues.filter(issue => !isUnder(issue.path, path))
    return kept.length === issues.length ? issues : kept
}

/** The issues after the items of the list at `listPath` moved or one was removed. */
export function remapIssues(issues: Issue[], listPath: string, map: IndexMap): Issue[] {
    return issues.flatMap(issue => {
        const path = remapPath(issue.path, listPath, map)
        return path === null
            ? []
            : [
                  path === issue.path
                      ? issue
                      : {
                            ...issue,
                            path,
                        },
              ]
    })
}

/** The list items on the way to `path` (`cases.3.keyClaims.0.text` → `cases.3`, `cases.3.keyClaims.0`). */
export function itemsOnPath(path: string): string[] {
    const keys = splitPath(path)
    const items: string[] = []
    keys.forEach((key, index) => {
        if (index > 0 && /^\d+$/.test(key)) items.push(keys.slice(0, index + 1).join('.'))
    })
    return items
}
