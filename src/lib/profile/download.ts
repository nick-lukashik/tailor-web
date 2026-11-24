/** Hands a blob to the browser as a file to save. Browser only. */
export function downloadBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.append(link)
    link.click()
    link.remove()
    // After the click has been taken: the download keeps its own reference.
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The profile document as a JSON file: `tailor-profile-v7.json`. */
export function downloadDocument(document: unknown, version: number | null): string {
    const name = `tailor-profile${version ? `-v${version}` : ''}.json`
    downloadBlob(
        new Blob(
            [
                `${JSON.stringify(document, null, 4)}\n`,
            ],
            {
                type: 'application/json',
            },
        ),
        name,
    )
    return name
}

/** The file name of a `content-disposition` header (`inline; filename="A-B-CV.pdf"`), or the fallback. */
export function fileNameOf(disposition: string | null, fallback: string): string {
    if (!disposition) return fallback
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]
    if (encoded) {
        try {
            return decodeURIComponent(encoded)
        } catch {
            return fallback
        }
    }
    return /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? fallback
}
