import { describe, expect, it } from 'vitest'
import { type BaseCvImport, type ProfileCase } from '@/lib/api/types'
import { applyBaseCvImport, baseCvFileKind } from './base-cv'
import { blankDocument } from './document'

const proposed = (id: string) =>
    ({
        id,
        employmentId: 'acme',
        title: `Case ${id}`,
    }) as ProfileCase

const imported: BaseCvImport = {
    baseCv: {
        title: 'Senior Engineer',
        stackLine: 'TypeScript',
        summary: 'Summary.',
        employments: [
            {
                employmentId: 'acme',
                caseIds: [
                    'c1',
                    'new-a',
                    'new-b',
                ],
            },
        ],
        skillRows: [],
    },
    cases: {
        matched: [
            {
                caseId: 'c1',
                bulletsMatched: [
                    'A bullet.',
                ],
                similarity: 0.9,
                sameText: false,
            },
        ],
        proposed: [
            proposed('new-a'),
            proposed('new-b'),
        ],
    },
    warnings: [],
}

describe('the base CV import', () => {
    it('knows a .tex and a PDF by the name, nothing else', () => {
        expect(baseCvFileKind('cv.TEX')).toBe('tex')
        expect(baseCvFileKind('cv.pdf')).toBe('pdf')
        expect(baseCvFileKind('cv.docx')).toBeNull()
    })

    it('adds the proposed cases taken; one left out leaves the base CV too', () => {
        const document = {
            ...blankDocument(),
            cases: [
                proposed('c1'),
            ],
        }
        const next = applyBaseCvImport(
            document,
            imported,
            new Set([
                'new-a',
            ]),
        )
        expect(next.cases.map(item => item.id)).toEqual([
            'c1',
            'new-a',
        ])
        expect(next.baseCv.employments[0]?.caseIds).toEqual([
            'c1',
            'new-a',
        ])
        expect(next.baseCv.title).toBe('Senior Engineer')
        // The rest of the document is as it was.
        expect(next.person).toBe(document.person)
    })
})
