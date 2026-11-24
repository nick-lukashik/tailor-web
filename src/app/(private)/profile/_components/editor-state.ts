import { type Profile, type ProfileDocument } from '@/lib/api/types'
import { blankDocument, type Section } from '@/lib/profile/document'
import { type Issue, itemsOnPath, remapIssues, sectionOf, withoutIssuesAt } from '@/lib/profile/issues'
import { type IndexMap, remapPath, setIn, splitPath } from '@/lib/profile/paths'
import { followEmploymentId, followProjectId } from '@/lib/profile/refs'

/**
 * Everything the editor holds: the saved profile it started from, the document as
 * edited, the backend's issues with the last save, which items are open and where
 * the person is.
 */
export type EditorState = {
    /** The saved profile; null before the first save. */
    base: Profile | null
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

export function initialState(base: Profile | null): EditorState {
    return {
        base,
        draft: base?.document ?? blankDocument(),
        issues: [],
        open: [],
        section: 'person',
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
                draft: action.base?.document ?? blankDocument(),
                issues: [],
                open: action.keepView ? state.open : [],
            }
    }
}

/** The DOM id of the control that edits `path`. */
export const fieldId = (path: string) => `f-${path}`
