import { type ProfileDocument, type ProfileSectionKey } from '@/lib/api/types'

/** The sections in the order of the document (and of the navigation). */
export const SECTIONS = [
    'person',
    'career',
    'employments',
    'cases',
    'skills',
    'education',
    'languages',
    'summary',
    'story',
    'applicationFacts',
    'answers',
    'voice',
    'settings',
    'baseCv',
    'cvRules',
] as const satisfies readonly ProfileSectionKey[]

export type Section = (typeof SECTIONS)[number]

export const isSection = (value: unknown): value is Section => SECTIONS.includes(value as Section)

/** The 12 categories a case is rated on, 0 to 5. */
export const CASE_CATEGORIES = [
    'FE',
    'BE',
    'AR',
    'RE',
    'PF',
    'QA',
    'SE',
    'OW',
    'EE',
    'CO',
    'UX',
    'AI',
] as const

export type CvRules = ProfileDocument['cvRules']

/** The CV rules of a blank document when the backend's own defaults could not be read. */
export const BLANK_CV_RULES: CvRules = {
    prompt: '',
    title: '',
    skillRows: '',
    fillPages: true,
}

type Json = Record<string, unknown>
const asJson = (value: unknown): Json => (typeof value === 'object' && value !== null ? (value as Json) : {})

/**
 * The backend's default CV rules (D-163), read from the JSON Schema of the document it serves
 * (`GET /profile/schema`): they are its rules in words, never copied here. Missing ones stay blank.
 */
export function cvRulesDefaults(schema: unknown): CvRules {
    const root = asJson(schema)
    const resolve = (node: Json): Json => {
        // `{ allOf: [{ $ref }] }` is how a section with a default points at its schema.
        const only = Array.isArray(node.allOf) && node.allOf.length === 1 ? asJson(node.allOf[0]) : node
        const ref = only.$ref
        if (typeof ref !== 'string') return only
        const name = ref.split('/').at(-1) ?? ''
        return asJson(asJson(root.$defs)[name] ?? asJson(asJson(root.definitions)[name]))
    }
    const rules = resolve(asJson(asJson(resolve(root).properties).cvRules))
    const fields = asJson(rules.properties)
    const text = (key: keyof CvRules) => {
        const value = asJson(fields[key]).default
        return typeof value === 'string' ? value : ''
    }
    const fill = asJson(fields.fillPages).default
    return {
        prompt: text('prompt'),
        title: text('title'),
        skillRows: text('skillRows'),
        fillPages: typeof fill === 'boolean' ? fill : true,
    }
}

/**
 * The document before the first save: what the backend makes of `{}` (a unit test
 * compares the two), so the form has every section to fill. The CV rules are the backend's.
 */
export function blankDocument(cvRules: CvRules = BLANK_CV_RULES): ProfileDocument {
    return {
        person: {
            names: [],
            signatures: [],
            location: {
                city: '',
                country: '',
                timezone: '',
            },
            links: [],
            citizenship: [],
            residence: [],
        },
        career: {
            headline: '',
            targetRoles: [],
            stackLine: '',
        },
        employments: [],
        cases: [],
        skills: [],
        education: {
            degrees: [],
            certificates: [],
        },
        languages: [],
        summary: [],
        story: {
            aboutMe: '',
            careerPath: [],
            personal: [],
            motivation: '',
        },
        applicationFacts: {
            workAuthorization: {
                byCountry: [],
            },
            relocation: {
                destinations: [],
            },
            workFormats: [],
            salary: [],
            contract: '',
            usTaxForm: '',
            eeo: 'prefer_not_to_say',
        },
        answers: [],
        voice: {
            rules: [],
            stopPhrases: [],
            templates: [],
            samples: [],
        },
        settings: {
            maxPages: 2,
            template: 'minimal-violet',
            font: '',
            cvLocale: 'en',
            factsMode: 'strict',
            cvShowLocation: true,
            cvShowPhone: true,
            promptAdditions: {
                cv: '',
                letters: '',
            },
        },
        baseCv: {
            title: '',
            stackLine: '',
            summary: '',
            employments: [],
            skillRows: [],
        },
        cvRules: {
            ...cvRules,
        },
    }
}

const size = (value: unknown) => (Array.isArray(value) ? value.length : 0)

/** How many entries a section holds, for the navigation; null where a count says nothing. */
export function sectionCount(document: ProfileDocument, section: Section): number | null {
    const value: unknown = document[section]
    if (Array.isArray(value)) return value.length
    const record = (value ?? {}) as Record<string, unknown>
    switch (section) {
        case 'education':
            return size(record.degrees) + size(record.certificates)
        case 'story':
            return size(record.personal) + size(record.careerPath)
        case 'voice':
            return size(record.rules) + size(record.templates)
        default:
            return null
    }
}
