/**
 * The backend names a problem with a path, an English sentence (Zod's, or the
 * schema's own) and a machine `code` (Zod's issue code or the cross-check's). To say
 * it in the reader's language, the code picks the family of the problem and the
 * sentence, recognized by its shape, the exact kind of `profile.issues` with its
 * numbers and names. Without a code (an older backend) the sentence alone decides; a
 * sentence that is not recognized is shown as the backend wrote it, unless its code
 * still says enough for a general text.
 */
export type IssueKind =
    | 'empty'
    | 'required'
    | 'type'
    | 'integer'
    | 'email'
    | 'url'
    | 'date'
    | 'option'
    | 'minLength'
    | 'maxLength'
    | 'minNumber'
    | 'maxNumber'
    | 'minItems'
    | 'maxItems'
    | 'unknownKey'
    | 'duplicateId'
    | 'noEmployment'
    | 'noProject'
    | 'noCase'
    | 'inBaseCvTwice'
    | 'caseOfOtherEmployment'
    | 'slug'
    | 'month'
    | 'e164'
    | 'telegram'
    | 'languageCode'
    | 'countryCode'
    | 'currencyCode'
    | 'questionClass'
    | 'pattern'

export type IssueText = {
    kind: IssueKind
    values: Record<string, string | number>
}

type Rule = [
    RegExp,
    IssueKind,
    string[]?,
]

// The first that matches wins: the particular before the general.
const RULES: Rule[] = [
    [
        /^Too small: expected string to have >=1 characters$/,
        'empty',
    ],
    [
        /^Invalid input: expected \w+, received (undefined|null)$/,
        'required',
    ],
    [
        /^Invalid input: expected int, received/,
        'integer',
    ],
    [
        /^Invalid input: expected/,
        'type',
    ],
    [
        /^Invalid email address$/,
        'email',
    ],
    [
        /^Invalid URL$/,
        'url',
    ],
    [
        /^Invalid ISO date$/,
        'date',
    ],
    [
        /^Invalid option: expected one of/,
        'option',
    ],
    [
        /^Too small: expected string to have >=(\d+) characters$/,
        'minLength',
        [
            'count',
        ],
    ],
    [
        /^Too big: expected string to have <=(\d+) characters$/,
        'maxLength',
        [
            'count',
        ],
    ],
    [
        /^Too small: expected number to be >=(-?\d+)$/,
        'minNumber',
        [
            'value',
        ],
    ],
    [
        /^Too big: expected number to be <=(-?\d+)$/,
        'maxNumber',
        [
            'value',
        ],
    ],
    [
        /^Too small: expected array to have >=(\d+) items$/,
        'minItems',
        [
            'count',
        ],
    ],
    [
        /^Too big: expected array to have <=(\d+) items$/,
        'maxItems',
        [
            'count',
        ],
    ],
    [
        /^Unrecognized keys?: (.+)$/,
        'unknownKey',
        [
            'keys',
        ],
    ],
    [
        /^duplicate id "(.*)"$/,
        'duplicateId',
        [
            'id',
        ],
    ],
    [
        /^no employment "(.*)"$/,
        'noEmployment',
        [
            'id',
        ],
    ],
    [
        /^no project "(.*)" in employment "(.*)"$/,
        'noProject',
        [
            'id',
            'employment',
        ],
    ],
    [
        /^no case "(.*)"$/,
        'noCase',
        [
            'id',
        ],
    ],
    [
        /^(?:employment|case) "(.*)" is already in the base CV$/,
        'inBaseCvTwice',
        [
            'id',
        ],
    ],
    [
        /^case "(.*)" belongs to employment "(.*)"$/,
        'caseOfOtherEmployment',
        [
            'id',
            'employment',
        ],
    ],
    [
        /^letters, digits and _ \. : - only/,
        'slug',
    ],
    [
        /^a month as YYYY-MM$/,
        'month',
    ],
    [
        /^E\.164:/,
        'e164',
    ],
    [
        /^a Telegram username without @$/,
        'telegram',
    ],
    [
        /^an ISO 639 code/,
        'languageCode',
    ],
    [
        /^an ISO 3166 code/,
        'countryCode',
    ],
    [
        /^an ISO 4217 code/,
        'currencyCode',
    ],
    [
        /^dotted lowercase words/,
        'questionClass',
    ],
    [
        /^Invalid string: must match pattern/,
        'pattern',
    ],
]

/** The kinds each issue code of the backend can stand for. */
const FAMILIES: Record<string, IssueKind[]> = {
    invalid_type: [
        'required',
        'integer',
        'type',
    ],
    too_small: [
        'empty',
        'minLength',
        'minNumber',
        'minItems',
    ],
    too_big: [
        'maxLength',
        'maxNumber',
        'maxItems',
    ],
    invalid_format: [
        'email',
        'url',
        'date',
        'slug',
        'month',
        'e164',
        'telegram',
        'languageCode',
        'countryCode',
        'currencyCode',
        'questionClass',
        'pattern',
    ],
    invalid_value: [
        'option',
    ],
    unrecognized_keys: [
        'unknownKey',
    ],
    duplicate_id: [
        'duplicateId',
        'inBaseCvTwice',
    ],
    unknown_employment: [
        'noEmployment',
    ],
    unknown_project: [
        'noProject',
    ],
    unknown_case: [
        'noCase',
    ],
    case_of_other_employment: [
        'caseOfOtherEmployment',
    ],
}

/** What a code says when its sentence is not recognized: only kinds that need no values. */
const GENERAL: Record<string, IssueKind> = {
    invalid_type: 'type',
    invalid_format: 'pattern',
    invalid_value: 'option',
}

export function issueText(message: string, code?: string | null): IssueText | null {
    const family = code ? FAMILIES[code] : undefined
    const known = recognize(message, family)
    if (known || !code) return known
    const general = GENERAL[code]
    return general
        ? {
              kind: general,
              values: {},
          }
        : null
}

function recognize(message: string, family?: IssueKind[]): IssueText | null {
    for (const [pattern, kind, names = []] of RULES) {
        if (family && !family.includes(kind)) continue
        const match = pattern.exec(message)
        if (!match) continue
        return {
            kind,
            values: Object.fromEntries(
                names.map((name, index) => {
                    const raw = match[index + 1] ?? ''
                    return [
                        name,
                        name === 'count' || name === 'value' ? Number(raw) : raw,
                    ]
                }),
            ),
        }
    }
    return null
}
