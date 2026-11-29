// A small reader of JSON Schema for the profile document as the backend describes it: the contract's
// OpenAPI components (the mock, the unit tests) or what `GET /profile/schema` answers (the import). No
// copy of the backend's schema: the defaults a document gets, and its problems worded as the backend
// (Zod 4) words them, so the issue texts (./issue-text.ts) meet the same sentences.

export type Json = Record<string, unknown>
export type Problem = {
    path: (string | number)[]
    message: string
    code: string
}

const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const asJson = (value: unknown): Json => (isJson(value) ? value : {})

/** The OpenAPI document's schemas as one JSON Schema rooted at `name`: `$ref`s point into `$defs`. */
export function schemaOf(openapi: unknown, name: string): Json {
    const schemas = asJson(asJson(asJson(openapi).components).schemas)
    const rewrite = (node: unknown): unknown => {
        if (Array.isArray(node)) return node.map(rewrite)
        if (!isJson(node)) return node
        return Object.fromEntries(
            Object.entries(node).map(([key, value]) => [
                key,
                key === '$ref' && typeof value === 'string'
                    ? value.replace('#/components/schemas/', '#/$defs/')
                    : rewrite(value),
            ]),
        )
    }
    const $defs = rewrite(schemas) as Json
    return {
        ...asJson($defs[name]),
        $defs,
    }
}

/** A node with `$ref` and a lone `allOf` followed; `nullable` is kept on the result. */
export function resolve(root: Json, node: unknown): Json {
    let current = asJson(node)
    let nullable = current.nullable === true
    for (;;) {
        if (typeof current.$ref === 'string') {
            current = asJson(asJson(root.$defs)[current.$ref.replace('#/$defs/', '')])
        } else if (Array.isArray(current.allOf) && current.allOf.length === 1 && !current.type) {
            current = asJson(current.allOf[0])
        } else break
        nullable ||= current.nullable === true
    }
    return nullable
        ? {
              ...current,
              nullable: true,
          }
        : current
}

const typeOf = (value: unknown) =>
    value === undefined
        ? 'undefined'
        : value === null
          ? 'null'
          : Array.isArray(value)
            ? 'array'
            : typeof value === 'number' && Number.isNaN(value)
              ? 'nan'
              : typeof value

/** The value with the defaults the backend fills in: defaults of missing keys, required objects opened. */
export function withDefaults(root: Json, schema: unknown, value: unknown): unknown {
    const node = resolve(root, schema)
    if (node.type === 'object' && isJson(value)) {
        const properties = asJson(node.properties)
        const required = Array.isArray(node.required) ? (node.required as string[]) : []
        const out: Json = {
            ...value,
        }
        for (const [key, child] of Object.entries(properties)) {
            const childNode = resolve(root, child)
            if (out[key] === undefined) {
                if ('default' in childNode) out[key] = structuredClone(childNode.default)
                else if (required.includes(key) && childNode.type === 'object') out[key] = {}
                else continue
            }
            out[key] = withDefaults(root, child, out[key])
        }
        return out
    }
    if (node.type === 'array' && Array.isArray(value)) return value.map(item => withDefaults(root, node.items, item))
    return value
}

const FORMATS: Record<
    string,
    [
        RegExp,
        string,
    ]
> = {
    email: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        'Invalid email address',
    ],
    uri: [
        /^[a-z][a-z0-9+.-]*:\/\/\S+$/i,
        'Invalid URL',
    ],
    date: [
        /^\d{4}-\d{2}-\d{2}$/,
        'Invalid ISO date',
    ],
    'date-time': [
        /^\d{4}-\d{2}-\d{2}T/,
        'Invalid ISO datetime',
    ],
}

/** What the value breaks of the schema, as the backend says it (`path` from the value's root). */
export function validate(root: Json, schema: unknown, value: unknown, path: (string | number)[] = []): Problem[] {
    const node = resolve(root, schema)
    const at = (message: string, code: string, where = path): Problem[] => [
        {
            path: where,
            message,
            code,
        },
    ]
    if (value === null && node.nullable) return []
    for (const key of [
        'anyOf',
        'oneOf',
    ] as const) {
        const options = node[key]
        if (Array.isArray(options)) {
            const results = options.map(option => validate(root, option, value, path))
            return results.some(problems => problems.length === 0) ? [] : (results[0] ?? [])
        }
    }
    if (Array.isArray(node.allOf)) return node.allOf.flatMap(part => validate(root, part, value, path))
    if (Array.isArray(node.enum)) {
        return node.enum.includes(value)
            ? []
            : at(
                  `Invalid option: expected one of ${node.enum.map(item => JSON.stringify(item)).join('|')}`,
                  'invalid_value',
              )
    }
    const type = node.type
    const actual = typeOf(value)
    const expected = type === 'integer' ? 'number' : type
    if (typeof type === 'string' && expected !== actual) {
        if (!(type === 'integer' && actual === 'number'))
            return at(
                `Invalid input: expected ${type === 'integer' ? 'int' : type}, received ${actual}`,
                'invalid_type',
            )
    }
    if (type === 'integer' && !Number.isInteger(value))
        return at(`Invalid input: expected int, received number`, 'invalid_type')
    if (type === 'number' || type === 'integer') {
        const number = value as number
        if (typeof node.minimum === 'number' && number < node.minimum)
            return at(`Too small: expected number to be >=${node.minimum}`, 'too_small')
        if (typeof node.maximum === 'number' && number > node.maximum)
            return at(`Too big: expected number to be <=${node.maximum}`, 'too_big')
        return []
    }
    if (type === 'string') {
        const text = value as string
        if (typeof node.minLength === 'number' && text.length < node.minLength)
            return at(`Too small: expected string to have >=${node.minLength} characters`, 'too_small')
        if (typeof node.maxLength === 'number' && text.length > node.maxLength)
            return at(`Too big: expected string to have <=${node.maxLength} characters`, 'too_big')
        const format = typeof node.format === 'string' ? FORMATS[node.format] : undefined
        if (format && !format[0].test(text)) return at(format[1], 'invalid_format')
        if (typeof node.pattern === 'string' && !new RegExp(node.pattern).test(text))
            return at(`Invalid string: must match pattern /${node.pattern}/`, 'invalid_format')
        return []
    }
    if (type === 'array') {
        const items = value as unknown[]
        if (typeof node.minItems === 'number' && items.length < node.minItems)
            return at(`Too small: expected array to have >=${node.minItems} items`, 'too_small')
        if (typeof node.maxItems === 'number' && items.length > node.maxItems)
            return at(`Too big: expected array to have <=${node.maxItems} items`, 'too_big')
        return items.flatMap((item, index) =>
            validate(root, node.items, item, [
                ...path,
                index,
            ]),
        )
    }
    if (type === 'object') {
        const record = value as Json
        const properties = asJson(node.properties)
        const required = Array.isArray(node.required) ? (node.required as string[]) : []
        const problems: Problem[] = []
        const unknown = Object.keys(record).filter(key => !(key in properties))
        if (node.additionalProperties === false && unknown.length > 0)
            problems.push({
                path,
                message: `Unrecognized key${unknown.length > 1 ? 's' : ''}: ${unknown.map(key => `"${key}"`).join(', ')}`,
                code: 'unrecognized_keys',
            })
        for (const [key, child] of Object.entries(properties)) {
            const where = [
                ...path,
                key,
            ]
            if (record[key] === undefined) {
                if (required.includes(key)) {
                    const childType = resolve(root, child).type
                    problems.push({
                        path: where,
                        message: `Invalid input: expected ${childType === 'integer' ? 'int' : (childType ?? 'value')}, received undefined`,
                        code: 'invalid_type',
                    })
                }
                continue
            }
            problems.push(...validate(root, child, record[key], where))
        }
        return problems
    }
    return []
}

/** The defaults of a schema's whole tree: what the backend makes of `{}`. */
export const defaultsOf = (root: Json) => withDefaults(root, root, {})
