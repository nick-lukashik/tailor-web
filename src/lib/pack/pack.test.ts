import { describe, expect, it, test } from 'vitest'
import { type PackAnswer, type PackContent } from '@/lib/api/types'
import { answerNeed, formAsText, lengthOf, mailtoOf, profileFieldHref } from './pack'

const answer = (patch: Partial<PackAnswer>): PackAnswer => ({
    key: 'q',
    label: 'Question',
    type: 'text',
    required: false,
    answer: '',
    source: 'generated',
    bankAnswerId: null,
    questionClass: null,
    edited: false,
    ...patch,
})

const texts = (subject: string, body: string) =>
    ({
        coverLetter: {
            text: '',
            edited: false,
        },
        emailSubject: {
            text: subject,
            edited: false,
        },
        emailBody: {
            text: body,
            edited: false,
        },
        telegram: {
            text: '',
            edited: false,
        },
        linkedin: {
            text: '',
            edited: false,
        },
    }) satisfies PackContent['texts']

describe('what an answer needs from the person', () => {
    test.for([
        [
            'salary',
            'applicationFacts.salary',
        ],
        [
            'work_authorization',
            'applicationFacts.workAuthorization.byCountry',
        ],
        [
            'work_authorization.sponsorship',
            'applicationFacts.workAuthorization.needsSponsorship',
        ],
        [
            'languages',
            'languages',
        ],
    ] as const)('a missing %s links to %s', ([questionClass, field]) => {
        expect(
            answerNeed(
                answer({
                    source: 'missing',
                    questionClass,
                }),
            ),
        ).toEqual({
            kind: 'fact',
            fact: questionClass,
            field,
        })
    })

    it('leaves consent, the address and unknown questions to the person', () => {
        expect(
            answerNeed(
                answer({
                    source: 'missing',
                    questionClass: 'consent',
                }),
            ),
        ).toEqual({
            kind: 'yourself',
            why: 'consent',
        })
        expect(
            answerNeed(
                answer({
                    source: 'missing',
                    questionClass: 'address',
                }),
            ),
        ).toEqual({
            kind: 'yourself',
            why: 'address',
        })
        expect(
            answerNeed(
                answer({
                    source: 'missing',
                }),
            ),
        ).toEqual({
            kind: 'yourself',
            why: 'other',
        })
    })

    it('marks EEO questions as the person’s even when Tailor declined them', () => {
        expect(
            answerNeed(
                answer({
                    source: 'facts',
                    questionClass: 'eeo',
                    answer: 'Decline',
                }),
            ),
        ).toEqual({
            kind: 'yourself',
            why: 'eeo',
        })
    })

    it('tells the CV upload from the letter', () => {
        expect(
            answerNeed(
                answer({
                    source: 'file',
                    key: 'resume',
                    label: 'Resume/CV',
                }),
            ),
        ).toEqual({
            kind: 'file',
            which: 'cv',
        })
        expect(
            answerNeed(
                answer({
                    source: 'file',
                    key: 'cover_letter',
                    label: 'Cover Letter',
                }),
            ),
        ).toEqual({
            kind: 'file',
            which: 'letter',
        })
    })

    it('needs nothing for an answered question', () => {
        expect(
            answerNeed(
                answer({
                    source: 'profile',
                    answer: 'Alex',
                }),
            ),
        ).toBeNull()
    })
})

describe('the pack as text', () => {
    it('copies the answered questions in order, files and blanks left out', () => {
        expect(
            formAsText([
                answer({
                    label: 'First name',
                    answer: 'Alex',
                    source: 'profile',
                }),
                answer({
                    label: 'Resume',
                    source: 'file',
                }),
                answer({
                    label: 'Salary',
                    source: 'missing',
                }),
                answer({
                    label: 'Why us?',
                    answer: 'Payments.',
                }),
            ]),
        ).toBe('First name\nAlex\n\nWhy us?\nPayments.')
        expect(formAsText([])).toBe('')
    })

    it('opens the e-mail with its subject and body, spaces kept', () => {
        const link = mailtoOf(texts('Senior role: React', 'Hello,\n\nA & B'), 'jobs@example.com')
        expect(link.startsWith('mailto:jobs%40example.com?')).toBe(true)
        const query = new URLSearchParams(link.split('?')[1])
        expect(query.get('subject')).toBe('Senior role: React')
        expect(query.get('body')).toBe('Hello,\n\nA & B')
        expect(link).not.toContain('+')
        expect(mailtoOf(texts('a', 'b')).startsWith('mailto:?')).toBe(true)
    })

    it('counts Telegram without its CV link, LinkedIn whole', () => {
        const url = 'https://cv.example.com/a/CV.pdf'
        expect(lengthOf('telegram', `Hi. CV: ${url}`, url)).toBe(8)
        expect(lengthOf('linkedin', `Hi. CV: ${url}`, url)).toBe(8 + url.length)
        expect(lengthOf('telegram', 'Привет', null)).toBe(6)
    })

    it('links a profile field by its section', () => {
        expect(profileFieldHref('applicationFacts.salary')).toBe(
            '/profile?section=applicationFacts&field=applicationFacts.salary',
        )
    })
})
