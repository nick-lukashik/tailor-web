import { type Profile, type ProfileDocument } from '@/lib/api/types'
import { blankDocument, type Section } from '@/lib/profile/document'
import { type Issue, itemsOnPath, remapIssues, sectionOf, withoutIssuesAt } from '@/lib/profile/issues'
import { getIn, type IndexMap, remapPath, setIn, splitPath } from '@/lib/profile/paths'
import { followCaseId, followEmploymentId, followProjectId } from '@/lib/profile/refs'

/**
 * Everything the editor holds: the saved profile it started from, the document as
 * edited, the backend's issues with the last save, which items are open and where
 * the person is.
 */
export type EditorState = {
    /** The saved profile; null before the first save. */
    base: Profile | null
    /** The document before the first save. */
    blank: ProfileDocument
    draft: ProfileDocument
    issues: Issue[]
    /** Paths of the list items that are open (`cases.3`). */
    open: string[]
    section: Section
    /** A field to bring into view and focus; `seq` makes every request a new one. */
    focus: {
        path: string
        seq: number
    } | null
}

export type EditorAction =
    | {
          type: 'set'
          path: string
          value: unknown
      }
    | {
          /** A list after items were added, removed or moved; `map` says where each old index went. */
          type: 'list'
          path: string
          value: unknown[]
          map?: IndexMap
          /** An item to open (a new one). */
          open?: string
      }
    | {
          /** An item put (back) into a list at `index`: a new one, or a removed one on Undo. */
          type: 'insert'
          path: string
          index: number
          value: unknown
          open?: boolean
      }
    | {
          type: 'toggle'
          path: string
      }
    | {
          type: 'section'
          section: Section
      }
    | {
          type: 'reveal'
          path: string
      }
    | {
          type: 'issues'
          issues: Issue[]
      }
    | {
          /** A document from outside (an import, a restored version): unsaved changes over the same base. */
          type: 'replace'
          document: ProfileDocument
      }
    | {
          /**
           * A save came back. The form takes the stored document (defaults filled in),
           * unless the person kept typing while it was in flight: then their text stays,
           * as unsaved changes over the new version.
           */
          type: 'saved'
          base: Profile
          submitted: ProfileDocument
      }
    | {
          /** The saved profile changed (a save, a reload): the form starts from it again. */
          type: 'reset'
          base: Profile | null
          /** Keep the open items and the section: the document is the one just saved. */
          keepView?: boolean
      }

export function initialState({
    base,
    section,
    blank = blankDocument(),
}: {
    base: Profile | null
    section: Section
    /** The document before the first save, with the backend's default CV rules. */
    blank?: ProfileDocument
}): EditorState {
    return {
        base,
        blank,
        draft: base?.document ?? blank,
        issues: [],
        open: [],
        section,
        focus: null,
    }
}

const remapOpen = (open: string[], listPath: string, map: IndexMap) =>
    open.flatMap(path => {
        const moved = remapPath(path, listPath, map)
        return moved === null
            ? []
            : [
                  moved,
              ]
    })

/** The draft with `value` at `path`; an edited employment or project id takes its cases along. */
function write(draft: ProfileDocument, path: string, value: unknown): ProfileDocument {
    const keys = splitPath(path)
    let document = draft
    if (typeof value === 'string' && keys[0] === 'employments' && keys.at(-1) === 'id') {
        if (keys.length === 3) document = followEmploymentId(document, Number(keys[1]), value)
        if (keys.length === 5 && keys[2] === 'projects')
            document = followProjectId(document, Number(keys[1]), Number(keys[3]), value)
    }
    if (typeof value === 'string' && keys[0] === 'cases' && keys.length === 3 && keys[2] === 'id')
        document = followCaseId(document, Number(keys[1]), value)
    return setIn(document, path, value)
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
    switch (action.type) {
        case 'set':
            return {
                ...state,
                draft: write(state.draft, action.path, action.value),
                issues: withoutIssuesAt(state.issues, action.path),
            }
        case 'list': {
            const { map } = action
            const open = map ? remapOpen(state.open, action.path, map) : state.open
            return {
                ...state,
                draft: setIn(state.draft, action.path, action.value),
                issues: map ? remapIssues(state.issues, action.path, map) : state.issues,
                open: action.open
                    ? [
                          ...open,
                          action.open,
                      ]
                    : open,
            }
        }
        case 'insert': {
            const current = getIn(state.draft, action.path)
            const list = Array.isArray(current) ? current : []
            const at = Math.min(Math.max(action.index, 0), list.length)
            const shift: IndexMap = index => (index >= at ? index + 1 : index)
            const open = remapOpen(state.open, action.path, shift)
            return {
                ...state,
                draft: setIn(state.draft, action.path, [
                    ...list.slice(0, at),
                    action.value,
                    ...list.slice(at),
                ]),
                issues: remapIssues(state.issues, action.path, shift),
                open: action.open
                    ? [
                          ...open,
                          `${action.path}.${at}`,
                      ]
                    : open,
            }
        }
        case 'toggle':
            return {
                ...state,
                open: state.open.includes(action.path)
                    ? state.open.filter(path => path !== action.path)
                    : [
                          ...state.open,
                          action.path,
                      ],
            }
        case 'section':
            return {
                ...state,
                section: action.section,
            }
        case 'reveal': {
            const items = itemsOnPath(action.path).filter(path => !state.open.includes(path))
            return {
                ...state,
                section: sectionOf(action.path) ?? state.section,
                open: [
                    ...state.open,
                    ...items,
                ],
                focus: {
                    path: action.path,
                    seq: (state.focus?.seq ?? 0) + 1,
                },
            }
        }
        case 'issues':
            return {
                ...state,
                issues: action.issues,
            }
        case 'replace':
            return {
                ...state,
                draft: action.document,
                issues: [],
                open: [],
            }
        case 'saved':
            return {
                ...state,
                base: action.base,
                draft: state.draft === action.submitted ? action.base.document : state.draft,
                issues: [],
            }
        case 'reset':
            return {
                ...state,
                base: action.base,
                draft: action.base?.document ?? state.blank,
                issues: [],
                open: action.keepView ? state.open : [],
            }
    }
}

/** The DOM id of the control that edits `path`. */
export const fieldId = (path: string) => `f-${path}`
