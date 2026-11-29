// The profile the mock starts with: invented data only.
const ratings = (given: Record<string, number>) => ({
    FE: 0,
    BE: 0,
    AR: 0,
    RE: 0,
    PF: 0,
    QA: 0,
    SE: 0,
    OW: 0,
    EE: 0,
    CO: 0,
    UX: 0,
    AI: 0,
    ...given,
})

export const profileCase = (
    id: string,
    employmentId: string,
    title: string,
    technologies: string[],
    given: Record<string, number>,
    extra: Record<string, unknown> = {},
) => ({
    id,
    employmentId,
    projectId: null,
    title,
    primaryTheme: '',
    secondaryThemes: [],
    achievementGroup: '',
    technologies,
    capabilities: [],
    keyClaims: [
        {
            id: `${id}-k1`,
            text: `${title}.`,
        },
    ],
    metricClaims: [],
    variants: {
        full: `${title}, described at full length for the seed profile.`,
        compact: `${title}, in short.`,
        minimal: `${title}.`,
    },
    categoryRatings: ratings(given),
    whenVacancyMentions: [],
    active: true,
    ...extra,
})

export const seedDocument = {
    person: {
        names: [
            {
                locale: 'en',
                firstName: 'Alex',
                lastName: 'Example',
            },
        ],
        signatures: [],
        email: 'alex@example.com',
        telegram: 'alex_example',
        location: {
            city: 'Lisbon',
            country: 'Portugal',
            timezone: 'UTC+0',
        },
        links: [
            {
                kind: 'github',
                url: 'https://github.com/example',
                label: 'github.com/example',
            },
            {
                kind: 'website',
                url: 'https://example.com',
                label: 'example.com',
            },
        ],
        citizenship: [],
        residence: [
            'Portugal',
        ],
    },
    career: {
        headline: 'Senior Full-Stack Engineer',
        targetRoles: [
            {
                role: 'fullstack',
                headline: 'Senior Full-Stack Engineer',
            },
        ],
        stackLine: 'TypeScript, React, Node.js, PostgreSQL',
        careerStartYear: 2016,
        seniority: 'senior',
    },
    employments: [
        {
            id: 'acme',
            kind: 'job',
            company: {
                name: 'Acme Print',
                website: 'https://acme.example.com',
                domain: 'E-commerce',
                industry: 'Print on demand',
                size: '200-500',
                description: 'A marketplace of printed goods.',
            },
            title: 'Senior Full-Stack Engineer',
            start: '2021-03',
            end: null,
            location: 'Remote',
            format: 'remote',
            order: 0,
            quota: {
                general: {
                    min: 3,
                    target: 5,
                },
                ai: {
                    min: 2,
                    target: 4,
                },
            },
            fixedBullets: [],
            projects: [
                {
                    id: 'checkout',
                    name: 'Checkout',
                    description: 'The order and payment flow.',
                },
            ],
        },
        {
            id: 'botlab',
            kind: 'job',
            company: {
                name: 'Botlab',
                domain: 'AI products',
                industry: '',
                size: '',
                description: 'An assistant for support teams.',
            },
            title: 'AI Engineer',
            start: '2019-01',
            end: '2021-02',
            location: 'Lisbon',
            order: 1,
            fixedBullets: [
                'Built the first version of the assistant alone.',
            ],
            projects: [],
        },
    ],
    cases: [
        profileCase(
            'c1',
            'acme',
            'Rebuilt the checkout on React',
            [
                'React',
                'TypeScript',
            ],
            {
                FE: 5,
                UX: 3,
            },
            {
                projectId: 'checkout',
                metricClaims: [
                    {
                        id: 'c1-m1',
                        text: 'Conversion grew by 12%.',
                    },
                ],
            },
        ),
        profileCase(
            'c2',
            'acme',
            'Split the order service out of the monolith',
            [
                'Node.js',
                'NestJS',
                'PostgreSQL',
            ],
            {
                BE: 5,
                AR: 4,
            },
        ),
        profileCase(
            'c3',
            'acme',
            'Cut page load time in half',
            [
                'React',
                'Redis',
            ],
            {
                PF: 5,
                FE: 3,
            },
        ),
        profileCase(
            'c4',
            'botlab',
            'Shipped answer drafting with an LLM',
            [
                'Python',
                'LLM',
            ],
            {
                AI: 5,
                BE: 2,
            },
        ),
        profileCase(
            'c5',
            'botlab',
            'Built the evaluation set for answers',
            [
                'Python',
                'LLM',
            ],
            {
                AI: 4,
                QA: 4,
            },
            {
                active: false,
            },
        ),
    ],
    skills: [
        {
            label: 'Frontend',
            items: [
                {
                    name: 'React',
                    aliases: [
                        'React.js',
                    ],
                    core: true,
                },
                {
                    name: 'TypeScript',
                    aliases: [],
                    core: true,
                },
            ],
        },
        {
            label: 'AI and LLM',
            items: [
                {
                    name: 'Prompt design',
                    aliases: [],
                    core: false,
                },
            ],
        },
    ],
    education: {
        degrees: [
            {
                institution: 'Example State University',
                degree: 'BSc',
                field: 'Computer Science',
                start: '2012-09',
                end: '2016-06',
            },
        ],
        certificates: [],
    },
    languages: [
        {
            code: 'en',
            name: 'English',
            level: 'c1',
            note: 'C1, full professional proficiency',
        },
    ],
    summary: [
        {
            id: 'profile',
            full: 'Full-stack engineer with eight years of product work.',
            compact: 'Full-stack engineer, eight years.',
        },
    ],
    story: {
        aboutMe: 'I like small teams and short feedback loops.',
        careerPath: [],
        personal: [],
        motivation: '',
    },
    applicationFacts: {
        workAuthorization: {
            needsSponsorship: false,
            byCountry: [],
        },
        relocation: {
            willing: false,
            destinations: [],
        },
        workFormats: [
            'remote',
        ],
        salary: [
            {
                amount: 90000,
                currency: 'EUR',
                period: 'year',
                basis: 'gross',
                contract: '',
            },
        ],
        noticePeriodWeeks: 4,
        contract: 'B2B contract',
        usTaxForm: '',
        eeo: 'prefer_not_to_say',
    },
    answers: [
        {
            id: 'a1',
            questionClass: 'motivation.company',
            locale: 'en',
            text: 'I pick products I would use myself.',
            short: '',
            tags: [],
        },
    ],
    voice: {
        rules: [
            'Short sentences, no superlatives.',
        ],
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
        title: 'Senior Full-Stack Engineer',
        stackLine: 'TypeScript · React · Node.js · PostgreSQL',
        summary:
            'Full-stack engineer with eight years of product work, from checkout flows to **LLM features**.\n\nI like small teams and short feedback loops.',
        employments: [
            {
                employmentId: 'acme',
                caseIds: [
                    'c1',
                    'c3',
                    'c2',
                ],
            },
            {
                employmentId: 'botlab',
                caseIds: [
                    'c4',
                ],
            },
        ],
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
                ],
            },
        ],
    },
}
