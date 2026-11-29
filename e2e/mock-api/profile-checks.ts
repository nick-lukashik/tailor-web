// The profile service's checks across sections, as the mock plays them: what a JSON Schema cannot say
// (unique ids, references between sections). Their sentences are the service's own; the codes are
// added by the server (./server.ts), as the service sends them.
// biome-ignore lint/style/useImportType: Node's type stripping keeps an inline-type import, and the types have no runtime module.
import type { ProfileDocument } from '../../src/lib/api/types.ts'

type Issue = {
    path: (string | number)[]
    message: string
}

/** Every repeated `id` of `items`, as an issue at `<path>.<index>.id`. */
function duplicateIds(
    items: readonly {
        id: string
    }[],
    path: (string | number)[],
): Issue[] {
    const seen = new Set<string>()
    const issues: Issue[] = []
    items.forEach((item, index) => {
        if (seen.has(item.id))
            issues.push({
                path: [
                    ...path,
                    index,
                    'id',
                ],
                message: `duplicate id "${item.id}"`,
            })
        seen.add(item.id)
    })
    return issues
}

/** What one section cannot see: unique ids, cases pointing at an employment and its project, the base CV. */
export function crossChecks(document: ProfileDocument): Issue[] {
    const issues: Issue[] = [
        ...duplicateIds(document.employments, [
            'employments',
        ]),
        ...document.employments.flatMap((employment, index) =>
            duplicateIds(employment.projects, [
                'employments',
                index,
                'projects',
            ]),
        ),
        ...duplicateIds(document.cases, [
            'cases',
        ]),
        ...duplicateIds(document.summary, [
            'summary',
        ]),
        ...duplicateIds(document.story.personal, [
            'story',
            'personal',
        ]),
        ...duplicateIds(document.answers, [
            'answers',
        ]),
        ...duplicateIds(document.voice.templates, [
            'voice',
            'templates',
        ]),
    ]
    const employments = new Map(
        document.employments.map(employment => [
            employment.id,
            employment,
        ]),
    )
    document.cases.forEach((profileCase, index) => {
        const employment = employments.get(profileCase.employmentId)
        if (!employment) {
            issues.push({
                path: [
                    'cases',
                    index,
                    'employmentId',
                ],
                message: `no employment "${profileCase.employmentId}"`,
            })
            return
        }
        if (profileCase.projectId && !employment.projects.some(project => project.id === profileCase.projectId))
            issues.push({
                path: [
                    'cases',
                    index,
                    'projectId',
                ],
                message: `no project "${profileCase.projectId}" in employment "${employment.id}"`,
            })
    })
    return [
        ...issues,
        ...baseCvChecks(document, employments),
    ]
}

/** The base CV names employments and cases that exist, each once, each case under its own employment. */
function baseCvChecks(document: ProfileDocument, employments: Map<string, unknown>): Issue[] {
    const issues: Issue[] = []
    const cases = new Map(
        document.cases.map(item => [
            item.id,
            item,
        ]),
    )
    const seenEmployments = new Set<string>()
    const seenCases = new Set<string>()
    document.baseCv.employments.forEach((entry, index) => {
        const path = [
            'baseCv',
            'employments',
            index,
        ]
        if (!employments.has(entry.employmentId))
            issues.push({
                path: [
                    ...path,
                    'employmentId',
                ],
                message: `no employment "${entry.employmentId}"`,
            })
        else if (seenEmployments.has(entry.employmentId))
            issues.push({
                path: [
                    ...path,
                    'employmentId',
                ],
                message: `employment "${entry.employmentId}" is already in the base CV`,
            })
        seenEmployments.add(entry.employmentId)
        entry.caseIds.forEach((caseId, position) => {
            const at = [
                ...path,
                'caseIds',
                position,
            ]
            const item = cases.get(caseId)
            if (!item)
                issues.push({
                    path: at,
                    message: `no case "${caseId}"`,
                })
            else if (seenCases.has(caseId))
                issues.push({
                    path: at,
                    message: `case "${caseId}" is already in the base CV`,
                })
            else if (item.employmentId !== entry.employmentId)
                issues.push({
                    path: at,
                    message: `case "${caseId}" belongs to employment "${item.employmentId}"`,
                })
            seenCases.add(caseId)
        })
    })
    return issues
}
