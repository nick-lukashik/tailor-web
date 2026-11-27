import { type ProfileDocument } from '@/lib/api/types'
import { deepEqual } from './diff'
import { isSection, SECTIONS, type Section } from './document'

/** What an imported JSON does to one section of the form. */
export type SectionChange = 'changed' | 'same' | 'absent'

export type ImportPlan = {
    /** The form's document after the import. */
    document: ProfileDocument
    sections: Record<Section, SectionChange>
    /** Top-level keys that are not sections: left out (the backend would refuse them). */
    unknownKeys: string[]
    changed: number
}

export type ImportError = 'empty' | 'notJson' | 'notObject' | 'noSections'

/** The JSON of a profile, either the document itself or an export with it under `document`. */
export function parseImport(text: string):
    | {
          ok: true
          value: Record<string, unknown>
      }
    | {
          ok: false
          error: ImportError
          detail?: string
      } {
    if (text.trim() === '')
        return {
            ok: false,
            error: 'empty',
        }
    let parsed: unknown
    try {
        parsed = JSON.parse(text)
    } catch (error) {
        return {
            ok: false,
            error: 'notJson',
            detail: error instanceof Error ? error.message : String(error),
        }
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
        return {
            ok: false,
            error: 'notObject',
        }
    const record = parsed as Record<string, unknown>
    // What GET /profile answers (`{ version, updatedAt, document }`) is accepted too.
    const inner = record.document
    const value =
        !Object.keys(record).some(isSection) && typeof inner === 'object' && inner !== null && !Array.isArray(inner)
            ? (inner as Record<string, unknown>)
            : record
    if (!Object.keys(value).some(isSection))
        return {
            ok: false,
            error: 'noSections',
        }
    return {
        ok: true,
        value: dropLegacy(value),
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/** Each item of a section's list through `change`; anything else as it is. */
const eachItem = (section: unknown, change: (item: Record<string, unknown>) => Record<string, unknown>) =>
    Array.isArray(section) ? section.map(item => (isRecord(item) ? change(item) : item)) : section

const withoutAiOnly = ({ aiOnly: _aiOnly, ...item }: Record<string, unknown>) => item

/**
 * An older export into today's shape, as the backend takes it (D-181): `aiOnly` of employments,
 * skill rows and summary paragraphs is dropped (D-161).
 */
export function dropLegacy(value: Record<string, unknown>): Record<string, unknown> {
    const next = {
        ...value,
    }
    if ('employments' in next) next.employments = eachItem(next.employments, withoutAiOnly)
    if ('skills' in next) next.skills = eachItem(next.skills, withoutAiOnly)
    if ('summary' in next) next.summary = eachItem(next.summary, withoutAiOnly)
    return next
}

/**
 * The sections of the file replace the form's; a section the file does not have
 * stays as it is. Nothing is saved: the result is the form's unsaved state.
 */
export function planImport(current: ProfileDocument, imported: Record<string, unknown>): ImportPlan {
    const document: Record<string, unknown> = {
        ...current,
    }
    const sections = {} as Record<Section, SectionChange>
    for (const section of SECTIONS) {
        if (!(section in imported)) {
            sections[section] = 'absent'
            continue
        }
        sections[section] = deepEqual(current[section], imported[section]) ? 'same' : 'changed'
        if (sections[section] === 'changed') document[section] = imported[section]
    }
    return {
        document: document as ProfileDocument,
        sections,
        unknownKeys: Object.keys(imported).filter(key => !isSection(key)),
        changed: SECTIONS.filter(section => sections[section] === 'changed').length,
    }
}
