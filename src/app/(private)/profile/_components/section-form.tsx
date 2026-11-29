'use client'

import { useTranslations } from 'next-intl'
import { type ProfileDocument } from '@/lib/api/types'
import { type Section } from '@/lib/profile/document'
import { MOVED_FIELDS, SECTION_FIELDS } from '@/lib/profile/form-spec'
import { asArray } from '@/lib/profile/paths'
import { BaseCvTools } from './base-cv-tools'
import { CasesSection } from './cases-section'
import { Fields } from './fields'

/** The form of one section: its title, what it is for, and its fields from the form spec. */
export function SectionForm({
    section,
    document,
    saved = false,
    dirty = false,
}: {
    section: Section
    document: ProfileDocument
    /** A version is saved: the base CV's PDF and preview have something to show. */
    saved?: boolean
    dirty?: boolean
}) {
    const t = useTranslations('profile.sections')
    const value: unknown = document[section]
    return (
        <section
            aria-labelledby="section-title"
            className="grid min-w-0 gap-6"
        >
            <div className="grid gap-2">
                <h2
                    id="section-title"
                    tabIndex={-1}
                    className="display text-4xl outline-none"
                >
                    {t(`${section}.title`)}
                </h2>
                <p className="max-w-3xl text-sm text-soft">{t(`${section}.lead`)}</p>
            </div>
            {section === 'baseCv' && (
                <BaseCvTools
                    saved={saved}
                    dirty={dirty}
                />
            )}
            {section === 'cases' ? (
                <CasesSection value={asArray(value)} />
            ) : (
                <Fields
                    specs={SECTION_FIELDS[section]}
                    base={section}
                    textBase={section}
                    value={value}
                />
            )}
            {MOVED_FIELDS.filter(moved => moved.section === section).map(moved => (
                <Fields
                    key={moved.base}
                    specs={moved.fields}
                    base={moved.base}
                    textBase={moved.base}
                    value={document[moved.base]}
                />
            ))}
        </section>
    )
}
