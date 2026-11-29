import { type PackAnswer, type PackContent } from '@/lib/api/types'

/**
 * The pack of an application apart from React: which profile field a missing fact lives in,
 * what the person must fill on the form, the text "copy all" puts on the clipboard, the
 * `mailto:` link of the e-mail, and the limits of the messages.
 */

/** The profile field each kind of fact comes from: a missing one links there. */
export const FACT_FIELDS = {
    salary: 'applicationFacts.salary',
    notice: 'applicationFacts.noticePeriodWeeks',
    start_date: 'applicationFacts.availableFrom',
    work_authorization: 'applicationFacts.workAuthorization.byCountry',
    'work_authorization.sponsorship': 'applicationFacts.workAuthorization.needsSponsorship',
    relocation: 'applicationFacts.relocation.willing',
    work_format: 'applicationFacts.workFormats',
    languages: 'languages',
} as const
export type FactKind = keyof typeof FACT_FIELDS

/** The kinds of open questions an answer may be kept under in the answers bank. */
export const BANK_CLASSES = [
    'motivation.company',
    'motivation.role',
    'about.self',
    'source',
    'experience.proud',
] as const
export type BankClass = (typeof BANK_CLASSES)[number]

/** Messages longer than this are cut by the channel (LinkedIn's note) or read badly (Telegram, the link aside). */
export const TEXT_LIMITS = {
    telegram: 600,
    linkedin: 300,
} as const

/** How the person deals with an answer. */
export type AnswerNeed =
    /** A fact the profile lacks: fill it there, then make the pack again. */
    | {
          kind: 'fact'
          fact: FactKind
          field: string
      }
    /** Consent, an EEO question, an address, or a question nothing answers: the person fills it on the form. */
    | {
          kind: 'yourself'
          why: 'consent' | 'eeo' | 'address' | 'other'
      }
    /** An upload. */
    | {
          kind: 'file'
          which: 'cv' | 'letter' | 'other'
      }
    | null

export function answerNeed(answer: PackAnswer): AnswerNeed {
    if (answer.source === 'file')
        return {
            kind: 'file',
            which: /cover|letter/i.test(`${answer.key} ${answer.label}`)
                ? 'letter'
                : /resume|cv\b|curriculum/i.test(`${answer.key} ${answer.label}`)
                  ? 'cv'
                  : 'other',
        }
    if (answer.questionClass === 'eeo')
        return {
            kind: 'yourself',
            why: 'eeo',
        }
    if (answer.source !== 'missing') return null
    if (answer.questionClass === 'consent' || answer.questionClass === 'address')
        return {
            kind: 'yourself',
            why: answer.questionClass,
        }
    const fact = answer.questionClass as FactKind | null
    if (fact && fact in FACT_FIELDS)
        return {
            kind: 'fact',
            fact,
            field: FACT_FIELDS[fact],
        }
    return {
        kind: 'yourself',
        why: 'other',
    }
}

/** The profile address of a field: the section, then the field. */
export const profileFieldHref = (field: string) =>
    `/profile?section=${encodeURIComponent(field.split('.')[0] ?? '')}&field=${encodeURIComponent(field)}`

/** Every answer the form can take as text, as "question, then answer", in the form's order. */
export function formAsText(answers: PackAnswer[]): string {
    return answers
        .filter(answer => answer.source !== 'file' && answer.answer.trim() !== '')
        .map(answer => `${answer.label}\n${answer.answer}`)
        .join('\n\n')
}

/** A `mailto:` link that opens the e-mail in the person's mail app, to the posting's address if it has one. */
export function mailtoOf(texts: PackContent['texts'], to?: string | null): string {
    const query = new URLSearchParams({
        subject: texts.emailSubject.text,
        body: texts.emailBody.text,
    })
    // Mail apps read `+` as a plus, not a space: spaces are written as %20.
    return `mailto:${to ? encodeURIComponent(to) : ''}?${query.toString().replace(/\+/g, '%20')}`
}

/** A message's length as the channel counts it: Telegram does not count the CV link against its limit. */
export function lengthOf(kind: keyof typeof TEXT_LIMITS, text: string, cvUrl: string | null) {
    const counted = kind === 'telegram' && cvUrl ? text.split(cvUrl).join('') : text
    return [
        ...counted,
    ].length
}
