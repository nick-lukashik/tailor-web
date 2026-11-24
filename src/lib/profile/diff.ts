import { type ProfileDocument } from '@/lib/api/types'
import { SECTIONS, type Section } from './document'

/** Same JSON; shared parts (the form copies only what it edits) are not walked. */
export function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
    if (Array.isArray(a) !== Array.isArray(b)) return false
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item, index) => deepEqual(item, b[index]))
    }
    const left = a as Record<string, unknown>
    const right = b as Record<string, unknown>
    const keys = Object.keys(left)
    return (
        keys.length === Object.keys(right).length && keys.every(key => key in right && deepEqual(left[key], right[key]))
    )
}

/** The sections that differ between two documents, in document order. */
export function changedSections(a: ProfileDocument, b: ProfileDocument): Section[] {
    return SECTIONS.filter(section => !deepEqual(a[section], b[section]))
}
