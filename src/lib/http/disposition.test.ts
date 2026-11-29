import { expect, test } from 'vitest'
import { inline } from './disposition'

test.for([
    [
        'attachment; filename="Alex-Example-CV.pdf"',
        'inline; filename="Alex-Example-CV.pdf"',
    ],
    [
        "attachment; filename*=UTF-8''%D0%9A.pdf",
        "inline; filename*=UTF-8''%D0%9A.pdf",
    ],
    [
        'attachment',
        'inline',
    ],
    [
        null,
        'inline',
    ],
] as const)('%s becomes %s', ([disposition, expected]) => {
    expect(inline(disposition)).toBe(expected)
})
