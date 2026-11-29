'use client'

import { useTranslations } from 'next-intl'
import { createContext, type Dispatch, use } from 'react'
import { type ProfileDocument } from '@/lib/api/types'
import { type Issue } from '@/lib/profile/issues'
import { type EditorAction } from './editor-state'

export type FormContextValue = {
    dispatch: Dispatch<EditorAction>
    issues: Issue[]
    open: string[]
    /** A saved version is shown: nothing can be edited. */
    readOnly: boolean
}

const FormContext = createContext<FormContextValue | null>(null)
export const FormProvider = FormContext

export function useForm(): FormContextValue {
    const value = use(FormContext)
    if (!value) throw new Error('useForm outside the profile form')
    return value
}

/** The whole document, for the few controls that look across sections (a case's employment). */
const DocumentContext = createContext<ProfileDocument | null>(null)
export const DocumentProvider = DocumentContext

export function useDocument(): ProfileDocument {
    const value = use(DocumentContext)
    if (!value) throw new Error('useDocument outside the profile form')
    return value
}

/**
 * The texts of a field by its key in the form spec (`person.links.url`): `_` is the
 * label, `_help` the hint, `_add` a list's "add" button. The keys are built at run
 * time, so they are checked against both catalogs by a unit test instead of the types.
 */
export function useFieldText() {
    const t = useTranslations('profile.fields')
    const read = (key: string) => (t.has(key as never) ? t(key as never) : undefined)
    return {
        label: (key: string) => read(`${key}._`) ?? key,
        help: (key: string) => read(`${key}._help`),
        add: (key: string) => read(`${key}._add`),
    }
}

/** The name of an option of a closed list (`profile.options.<set>.<value>`); the raw value if unknown. */
export function useOptionText() {
    const t = useTranslations('profile.options')
    return (set: string, value: string) => {
        const key = `${set}.${value}`
        return t.has(key as never) ? t(key as never) : value
    }
}
