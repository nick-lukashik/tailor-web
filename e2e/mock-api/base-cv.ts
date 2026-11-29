// The base CV routes of tailor-api-profile as the gateway passes them (D-176, D-179), in memory:
// what an uploaded `.tex` or PDF is read into (always the same invented structure, against the seed's
// cases), and the preview of a saved document. Invented data only.
//   a file whose name is not .tex or .pdf      400
//   a file with "!unreadable" in it            422
//   over 2 MiB                                 413
// biome-ignore lint/style/useImportType: Node's type stripping keeps an inline-type import, and the types have no runtime module.
import type { ProfileDocument } from '../../src/lib/api/types.ts'
import { profileCase } from './seed.ts'

export const BASE_CV_MAX_BYTES = 2 * 1024 * 1024

type Reply = {
    status: number
    body: unknown
}

const refuse = (status: number, code: string, message: string): Reply => ({
    status,
    body: {
        code,
        message,
        details: [],
    },
})

/** The one file part of a multipart body: its name and its bytes as text. */
export function filePart(
    raw: Buffer,
    contentType: string | undefined,
): {
    name: string
    text: string
} | null {
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType ?? '')
    const mark = boundary?.[1] ?? boundary?.[2]
    if (!mark) return null
    const body = raw.toString('latin1')
    for (const part of body.split(`--${mark}`)) {
        const name = /filename="([^"]*)"/.exec(part)?.[1]
        if (name === undefined) continue
        const start = part.indexOf('\r\n\r\n')
        if (start < 0) return null
        return {
            name,
            text: part.slice(start + 4).replace(/\r\n$/, ''),
        }
    }
    return null
}

/** `POST /profile/base-cv/import`: the file read into a base CV, nothing saved. */
export function importBaseCv(
    file: {
        name: string
        text: string
    } | null,
    size: number,
    saved: boolean,
): Reply {
    if (size > BASE_CV_MAX_BYTES) return refuse(413, 'PAYLOAD_TOO_LARGE', 'The file is over 2 MiB')
    if (!file) return refuse(400, 'VALIDATION_FAILED', 'file: one .tex or .pdf file')
    const kind = file.name.toLowerCase().endsWith('.tex')
        ? 'tex'
        : file.name.toLowerCase().endsWith('.pdf')
          ? 'pdf'
          : null
    if (!kind) return refuse(400, 'VALIDATION_FAILED', 'file: a .tex or a .pdf')
    if (file.text.includes('!unreadable')) return refuse(422, 'UNPROCESSABLE', 'The PDF has no text layer')
    const proposed = profileCase(
        'c-queue',
        'acme',
        'Moved the payment retries to a queue',
        [
            'RabbitMQ',
            'Node.js',
        ],
        {
            BE: 4,
            RE: 3,
        },
    )
    return {
        status: 200,
        body: {
            baseCv: {
                title: 'Senior Full-Stack Engineer (Payments)',
                stackLine: 'TypeScript · React · Node.js · PostgreSQL · RabbitMQ',
                summary:
                    kind === 'tex'
                        ? 'Full-stack engineer with eight years of product work and **payments** at scale.\n\nI like small teams and short feedback loops.'
                        : 'Full-stack engineer with eight years of product work and payments at scale.\n\nI like small teams and short feedback loops.',
                employments: saved
                    ? [
                          {
                              employmentId: 'acme',
                              caseIds: [
                                  'c3',
                                  'c1',
                                  'c-queue',
                              ],
                          },
                          {
                              employmentId: 'botlab',
                              caseIds: [
                                  'c5',
                              ],
                          },
                      ]
                    : [],
                skillRows: [
                    {
                        label: 'Frontend',
                        items: [
                            'React',
                            'TypeScript',
                        ],
                    },
                    {
                        label: 'Backend',
                        items: [
                            'Node.js',
                            'PostgreSQL',
                            'RabbitMQ',
                        ],
                    },
                    {
                        label: 'Tools',
                        items: [
                            'Docker',
                            'GitHub Actions',
                        ],
                    },
                ],
            },
            cases: saved
                ? {
                      matched: [
                          {
                              caseId: 'c3',
                              bulletsMatched: [
                                  'Cut page load time in half.',
                              ],
                              similarity: 1,
                              sameText: true,
                          },
                          {
                              caseId: 'c1',
                              bulletsMatched: [
                                  'Rebuilt the checkout in React; conversion grew.',
                              ],
                              similarity: 0.82,
                              sameText: false,
                          },
                          {
                              caseId: 'c5',
                              bulletsMatched: [
                                  'Built the evaluation set for answers.',
                              ],
                              similarity: 0.97,
                              sameText: true,
                          },
                      ],
                      proposed: [
                          proposed,
                      ],
                  }
                : {
                      matched: [],
                      proposed: [],
                  },
            warnings: [
                ...(kind === 'pdf'
                    ? [
                          'A PDF has no bold: the highlights of the summary are lost. A .tex keeps them.',
                      ]
                    : []),
                ...(saved
                    ? []
                    : [
                          'No profile is saved yet: no employment or case could be matched.',
                      ]),
            ],
        },
    }
}

/** `GET /profile/base-cv/preview`: what the PDF of a saved document prints. */
export function baseCvPreview(document: ProfileDocument, version: number) {
    const { baseCv } = document
    const empty = baseCv.employments.length === 0
    const employments = empty
        ? document.employments.map(employment => ({
              employmentId: employment.id,
              caseIds: document.cases.filter(item => item.employmentId === employment.id).map(item => item.id),
          }))
        : baseCv.employments
    return {
        version,
        selection: empty ? 'profile' : 'baseCv',
        title: baseCv.title || document.career.headline,
        stackLine: baseCv.stackLine || document.career.stackLine,
        summary: (baseCv.summary || (document.summary[0]?.full ?? '')).split(/\n\s*\n/).filter(Boolean),
        employments: employments.flatMap(entry => {
            const employment = document.employments.find(item => item.id === entry.employmentId)
            if (!employment) return []
            return [
                {
                    employmentId: employment.id,
                    title: employment.title,
                    company: employment.company.name,
                    dates: `${employment.start} – ${employment.end ?? 'Present'}`,
                    location: employment.location,
                    description: employment.company.description,
                    bullets: [
                        ...employment.fixedBullets.map(text => ({
                            caseId: null,
                            text,
                        })),
                        ...entry.caseIds.flatMap(caseId => {
                            const item = document.cases.find(each => each.id === caseId)
                            return item
                                ? [
                                      {
                                          caseId,
                                          text: item.variants.full,
                                      },
                                  ]
                                : []
                        }),
                    ],
                },
            ]
        }),
        skillRows:
            baseCv.skillRows.length > 0
                ? baseCv.skillRows
                : document.skills.map(row => ({
                      label: row.label,
                      items: row.items.map(item => item.name),
                  })),
        issues: [],
    }
}
