import { type IntakeEntry, type IntakeItem, type IntakeStage } from '@/lib/api/types'

/** At most this many entries go in one intake (the API's limit). */
export const INTAKE_MAX = 200
/** The longest text the API takes. */
export const TEXT_MAX = 100_000

const isLink = (line: string) => {
    try {
        return /^https?:$/.test(new URL(line).protocol)
    } catch {
        return false
    }
}

const ipHost = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i

/**
 * An `http://` link as `https://` (port 80 dropped): Tailor reads links on https only.
 * A link to an IP address or `localhost` stays as it is (local stands).
 */
export function httpsLink(link: string): string {
    if (!/^http:/i.test(link)) return link
    try {
        const url = new URL(link)
        if (url.hostname === 'localhost' || ipHost.test(url.hostname)) return link
        url.protocol = 'https:'
        if (url.port === '80') url.port = ''
        return url.href
    } catch {
        return link
    }
}

/**
 * Links pasted one per line (or several on a line, separated by spaces): the links in
 * their order, each once (`http` taken as `https`), and the lines that are not links, to say so instead of
 * refusing all of them.
 */
export function parseLinks(text: string): {
    links: string[]
    rejected: string[]
} {
    const links: string[] = []
    const rejected: string[] = []
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim()
        if (!line) continue
        const parts = line.split(/\s+/)
        if (!parts.every(isLink)) {
            rejected.push(line)
            continue
        }
        for (const part of parts.map(httpsLink)) if (!links.includes(part)) links.push(part)
    }
    return {
        links,
        rejected,
    }
}

/** One entry of the quick add bar: a link if it is one, else the text of a vacancy. */
export function quickEntry(value: string): IntakeEntry | null {
    const trimmed = value.trim()
    if (!trimmed) return null
    return isLink(trimmed)
        ? {
              url: httpsLink(trimmed),
          }
        : {
              text: trimmed,
          }
}

/** Where an item stands, from the person's side. */
export type StageGroup = 'moving' | 'waitsForPerson' | 'done'

export function stageGroup(stage: IntakeStage): StageGroup {
    if (stage === 'needs_text' || stage === 'failed') return 'waitsForPerson'
    if (stage === 'in_catalog' || stage === 'duplicate') return 'done'
    return 'moving'
}

/** How many items passed each step: read (has a text), parsed, in the base. */
export function steps(items: IntakeItem[]) {
    const read = items.filter(
        item =>
            ![
                'queued',
                'needs_text',
            ].includes(item.stage),
    ).length
    const parsed = items.filter(item =>
        [
            'parsed',
            'in_catalog',
            'duplicate',
        ].includes(item.stage),
    ).length
    const based = items.filter(item => item.stage === 'in_catalog' || item.stage === 'duplicate').length
    return {
        total: items.length,
        read,
        parsed,
        based,
        waiting: items.filter(item => stageGroup(item.stage) === 'waitsForPerson').length,
    }
}

/** A link shortened for a row: host and path, no scheme, no `www.`. */
export function shortLink(url: string): string {
    try {
        const parsed = new URL(url)
        const path = parsed.pathname.replace(/\/$/, '')
        return `${parsed.host.replace(/^www\./, '')}${path}`
    } catch {
        return url
    }
}
