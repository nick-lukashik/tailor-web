/**
 * Paths into the profile document as dotted strings (`cases.3.variants.full`), the
 * form the backend's issues take after `pathOf` (src/lib/api/errors.ts). No key of
 * the document contains a dot.
 */

export const joinPath = (base: string, key: string | number) => (base === '' ? String(key) : `${base}.${key}`)

export const splitPath = (path: string) => (path === '' ? [] : path.split('.'))

/** `cases.3.title` is under `cases.3` and under itself. */
export const isUnder = (path: string, base: string) => base === '' || path === base || path.startsWith(`${base}.`)

type Container = Record<string, unknown> | unknown[]

const isContainer = (value: unknown): value is Container => typeof value === 'object' && value !== null

export function getIn(root: unknown, path: string): unknown {
    let current = root
    for (const key of splitPath(path)) {
        if (!isContainer(current)) return undefined
        current = (current as Record<string, unknown>)[key]
    }
    return current
}

function setKey(container: unknown, key: string, value: unknown): Container {
    if (Array.isArray(container)) {
        const copy = [
            ...container,
        ]
        copy[Number(key)] = value
        return copy
    }
    const copy = {
        ...(isContainer(container) ? (container as Record<string, unknown>) : {}),
    }
    // An optional field that is cleared leaves the document: the backend refuses `undefined` as JSON has none.
    if (value === undefined) delete copy[key]
    else copy[key] = value
    return copy
}

/**
 * A copy of `root` with `value` at `path`; everything off the path is shared with
 * the original, so unchanged parts of the form keep their identity. `undefined`
 * removes an object's key.
 */
export function setIn<T>(root: T, path: string, value: unknown): T {
    const keys = splitPath(path)
    if (keys.length === 0) return value as T
    const write = (node: unknown, depth: number): unknown => {
        const key = keys[depth] as string
        if (depth === keys.length - 1) return setKey(node, key, value)
        const child = isContainer(node) ? (node as Record<string, unknown>)[key] : undefined
        return setKey(node, key, write(child, depth + 1))
    }
    return write(root, 0) as T
}

export const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
export const asRecord = (value: unknown): Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
export const asText = (value: unknown): string =>
    typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''

/** Where each item of a list goes: its new index, or null when it is removed. */
export type IndexMap = (index: number) => number | null

export const removal =
    (removed: number): IndexMap =>
    index =>
        index === removed ? null : index > removed ? index - 1 : index

export const swap =
    (a: number, b: number): IndexMap =>
    index =>
        index === a ? b : index === b ? a : index

/** `path` after the items of the list at `listPath` moved; null when its item is gone. */
export function remapPath(path: string, listPath: string, map: IndexMap): string | null {
    if (path === listPath || !isUnder(path, listPath)) return path
    const rest = splitPath(listPath === '' ? path : path.slice(listPath.length + 1))
    const index = Number(rest[0])
    if (!Number.isInteger(index)) return path
    const moved = map(index)
    if (moved === null) return null
    return [
        ...splitPath(listPath),
        moved,
        ...rest.slice(1),
    ].join('.')
}
