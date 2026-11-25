/** One line of a diff: in both texts, only in the first (`removed`) or only in the second (`added`). */
export type DiffLine = {
    kind: 'same' | 'removed' | 'added'
    text: string
}

/** A stretch of the diff: changed lines, or unchanged ones that may be folded away. */
export type DiffPart =
    | {
          kind: 'change'
          lines: DiffLine[]
      }
    | {
          kind: 'same'
          lines: DiffLine[]
      }

const split = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n')

/**
 * The lines of `before` and `after` in order, by their longest common subsequence: what a
 * person sees when two versions of a CV are put one over the other. Trailing spaces are not
 * a change. Quadratic in lines, which a two-page CV (about 150) easily allows.
 */
export function diffLines(before: string, after: string): DiffLine[] {
    const a = split(before)
    const b = split(after)
    const same = (i: number, j: number) => a[i]?.trimEnd() === b[j]?.trimEnd()
    // lengths[i][j]: the common subsequence of a[i..] and b[j..].
    const lengths = Array.from(
        {
            length: a.length + 1,
        },
        () => new Array<number>(b.length + 1).fill(0),
    )
    for (let i = a.length - 1; i >= 0; i--) {
        const row = lengths[i] as number[]
        const next = lengths[i + 1] as number[]
        for (let j = b.length - 1; j >= 0; j--)
            row[j] = same(i, j) ? (next[j + 1] as number) + 1 : Math.max(next[j] as number, row[j + 1] as number)
    }
    const lines: DiffLine[] = []
    let i = 0
    let j = 0
    while (i < a.length || j < b.length) {
        if (i < a.length && j < b.length && same(i, j)) {
            lines.push({
                kind: 'same',
                text: b[j] as string,
            })
            i++
            j++
        } else if (j < b.length && (i === a.length || (lengths[i]?.[j + 1] ?? 0) >= (lengths[i + 1]?.[j] ?? 0))) {
            lines.push({
                kind: 'added',
                text: b[j] as string,
            })
            j++
        } else {
            lines.push({
                kind: 'removed',
                text: a[i] as string,
            })
            i++
        }
    }
    // Within a change, what went comes before what came.
    return orderChanges(lines)
}

function orderChanges(lines: DiffLine[]): DiffLine[] {
    const out: DiffLine[] = []
    let run: DiffLine[] = []
    const flush = () => {
        out.push(...run.filter(line => line.kind === 'removed'), ...run.filter(line => line.kind === 'added'))
        run = []
    }
    for (const line of lines) {
        if (line.kind === 'same') {
            flush()
            out.push(line)
        } else run.push(line)
    }
    flush()
    return out
}

/** The diff in stretches: changes, and the unchanged lines between them. */
export function diffParts(lines: DiffLine[]): DiffPart[] {
    const parts: DiffPart[] = []
    for (const line of lines) {
        const kind = line.kind === 'same' ? 'same' : 'change'
        const last = parts.at(-1)
        if (last?.kind === kind) last.lines.push(line)
        else
            parts.push({
                kind,
                lines: [
                    line,
                ],
            })
    }
    return parts
}
