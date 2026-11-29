import { SECTIONS } from './document'
import { type Issue } from './issues'
import { type Json, resolve, validate, withDefaults } from './json-schema'

/**
 * An imported document as the backend would store it, by the JSON Schema the backend serves
 * (`GET /profile/schema`): defaults filled in, section by section, so the comparison with the form
 * shows real changes only; `issues` says what the backend would refuse. A section it refuses is
 * kept as it is (the form shows it, the backend names what is wrong on save). Without the schema
 * the document stays as written and nothing is announced: the save still says it.
 */
export function normalizeImport(
    imported: Record<string, unknown>,
    schema: Json | null,
): {
    value: Record<string, unknown>
    issues: Issue[]
} {
    if (!schema)
        return {
            value: imported,
            issues: [],
        }
    const properties = resolve(schema, schema).properties as Json | undefined
    const value: Record<string, unknown> = {
        ...imported,
    }
    const issues: Issue[] = []
    for (const section of SECTIONS) {
        const sectionSchema = properties?.[section]
        if (!(section in imported) || !sectionSchema) continue
        const filled = withDefaults(schema, sectionSchema, imported[section])
        const problems = validate(schema, sectionSchema, filled, [
            section,
        ])
        if (problems.length === 0) value[section] = filled
        issues.push(
            ...problems.map(problem => ({
                path: problem.path.map(String).join('.'),
                message: problem.message,
            })),
        )
    }
    return {
        value,
        issues,
    }
}
