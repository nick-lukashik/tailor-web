/**
 * The backend names a problem with a path and an English sentence (Zod's, or the
 * schema's own), no code. To say it in the reader's language, the sentence is
 * recognized by its shape and mapped to a key of `profile.issues` with its numbers
 * and names; a sentence that is not recognized is shown as the backend wrote it.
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

export function issueText(message: string): IssueText | null {
    for (const [pattern, kind, names = []] of RULES) {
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
