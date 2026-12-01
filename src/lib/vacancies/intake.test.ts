import { describe, expect, it, test } from 'vitest'
import { type IntakeItem, type IntakeStage } from '@/lib/api/types'
import { httpsLink, parseLinks, quickEntry, shortLink, stageGroup, steps } from './intake'

const item = (stage: IntakeStage) =>
    ({
        stage,
    }) as IntakeItem

describe('intake', () => {
    it('takes links one per line, each once, and names the lines that are not links', () => {
        expect(
            parseLinks(
                ' https://jobs.example.com/a\n\nhttps://jobs.example.com/b https://jobs.example.com/a\nnot a link\nftp://example.com/x',
            ),
        ).toEqual({
            links: [
                'https://jobs.example.com/a',
                'https://jobs.example.com/b',
            ],
            rejected: [
                'not a link',
                'ftp://example.com/x',
            ],
        })
        expect(parseLinks('  \n ')).toEqual({
            links: [],
            rejected: [],
        })
    })

    test.for([
        [
            'https://jobs.example.com/a ',
            {
                url: 'https://jobs.example.com/a',
            },
        ],
        [
            'We are hiring a React engineer',
            {
                text: 'We are hiring a React engineer',
            },
        ],
        [
            '   ',
            null,
        ],
    ] as const)('a quick entry of %j', ([value, entry]) => {
        expect(quickEntry(value)).toEqual(entry)
    })

    test.for([
        [
            'queued',
            'moving',
        ],
        [
            'fetched',
            'moving',
        ],
        [
            'parsed',
            'moving',
        ],
        [
            'needs_text',
            'waitsForPerson',
        ],
        [
            'failed',
            'waitsForPerson',
        ],
        [
            'in_catalog',
            'done',
        ],
        [
            'duplicate',
            'done',
        ],
    ] as const)('%s is %s', ([stage, group]) => {
        expect(stageGroup(stage)).toBe(group)
    })

    it('counts the items past each step', () => {
        expect(
            steps(
                (
                    [
                        'queued',
                        'needs_text',
                        'fetched',
                        'failed',
                        'parsed',
                        'in_catalog',
                        'duplicate',
                    ] as const
                ).map(item),
            ),
        ).toEqual({
            total: 7,
            read: 5,
            parsed: 3,
            based: 2,
            waiting: 2,
        })
        expect(steps([])).toEqual({
            total: 0,
            read: 0,
            parsed: 0,
            based: 0,
            waiting: 0,
        })
    })

    it('shortens a link to host and path', () => {
        expect(shortLink('https://www.example.com/jobs/1/')).toBe('example.com/jobs/1')
        expect(shortLink('not a url')).toBe('not a url')
    })

    it('takes http links as https before they are sent', () => {
        expect(httpsLink('http://jobs.example.com/a?b=1')).toBe('https://jobs.example.com/a?b=1')
        expect(httpsLink('HTTP://jobs.example.com:80/a')).toBe('https://jobs.example.com/a')
        expect(httpsLink('https://jobs.example.com/a')).toBe('https://jobs.example.com/a')
        expect(httpsLink('http://127.0.0.1:3000/a')).toBe('http://127.0.0.1:3000/a')
        expect(parseLinks('http://jobs.example.com/a\nhttps://jobs.example.com/a').links).toEqual([
            'https://jobs.example.com/a',
        ])
        expect(quickEntry('http://jobs.example.com/b')).toEqual({
            url: 'https://jobs.example.com/b',
        })
    })
})
