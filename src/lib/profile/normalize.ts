import { z } from 'zod'
import { SECTIONS } from './document'
import { type Issue } from './issues'
import { documentShape, profileDocumentSchema } from './schema'

// The CSP has no 'unsafe-eval', and Zod probes `new Function` for its JIT.
z.config({
    jitless: true,
})

/**
 * An imported document as the backend would store it: defaults filled in, section
 * by section, so the comparison with the form shows real changes only. A section
 * the schema refuses is kept as it is (the form shows it, the backend names what is
 * wrong on save); `issues` says what the whole document would be refused for.
 * Loaded on demand (the import dialog): Zod stays out of the page's first bundle.
 */
export function normalizeImport(imported: Record<string, unknown>): {
    value: Record<string, unknown>
    issues: Issue[]
} {
    const value: Record<string, unknown> = {
        ...imported,
    }
    for (const section of SECTIONS) {
        if (!(section in imported)) continue
        const parsed = documentShape.shape[section].safeParse(imported[section])
        if (parsed.success) value[section] = parsed.data
    }
    const whole = profileDocumentSchema.safeParse(
        Object.fromEntries(Object.entries(imported).filter(([key]) => (SECTIONS as readonly string[]).includes(key))),
    )
    return {
        value,
        issues: whole.success
            ? []
            : whole.error.issues.map(issue => ({
                  path: issue.path.map(String).join('.'),
                  message: issue.message,
              })),
    }
}
