/** The API's `attachment; filename=…` as `inline` with the same name, so a frame shows the PDF. */
export function inline(disposition: string | null): string {
    const name = disposition?.match(/;\s*(filename\*?=.*)$/i)?.[1]
    return name ? `inline; ${name}` : 'inline'
}
