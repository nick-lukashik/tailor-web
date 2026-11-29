import { describe, expect, it } from 'vitest'
import { diffLines, diffParts } from './line-diff'

describe('a line diff', () => {
    it('keeps equal texts as they are', () => {
        expect(diffLines('a\nb', 'a\nb\n')).toEqual([
            {
                kind: 'same',
                text: 'a',
            },
            {
                kind: 'same',
                text: 'b',
            },
        ])
    })

    it('shows a changed line as removed, then added', () => {
        expect(
            diffLines('title\nold bullet\nend', 'title\nnew bullet\nend').map(line => `${line.kind}:${line.text}`),
        ).toEqual([
            'same:title',
            'removed:old bullet',
            'added:new bullet',
            'same:end',
        ])
    })

    it('finds lines added and dropped around common ones', () => {
        expect(diffLines('a\nb\nc\nd', 'b\nc\nx\nd\ne').map(line => `${line.kind}:${line.text}`)).toEqual([
            'removed:a',
            'same:b',
            'same:c',
            'added:x',
            'same:d',
            'added:e',
        ])
    })

    it('handles empty texts and Windows line ends', () => {
        expect(diffLines('', 'a')).toEqual([
            {
                kind: 'removed',
                text: '',
            },
            {
                kind: 'added',
                text: 'a',
            },
        ])
        expect(diffLines('a\r\nb ', 'a\nb').every(line => line.kind === 'same')).toBe(true)
    })

    it('groups lines into changes and unchanged stretches', () => {
        const parts = diffParts(diffLines('a\nb\nc\nd', 'a\nx\nc\nd'))
        expect(parts.map(part => `${part.kind}:${part.lines.length}`)).toEqual([
            'same:1',
            'change:2',
            'same:2',
        ])
    })
})
