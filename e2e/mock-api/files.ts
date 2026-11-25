// Files the mock serves: a one-page PDF and a page image, both invented and tiny.
import { deflateSync } from 'node:zlib'

/** A one-page PDF that says what it is, so a preview shows something (invented person). */
export function pdfOf(lines: string[]): Buffer {
    const text = lines
        .map(
            (line, index) =>
                `BT /F1 ${index === 0 ? 18 : 11} Tf 56 ${780 - index * 22} Td (${line.replace(/[()\\]/g, '')}) Tj ET`,
        )
        .join('\n')
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
        `<< /Length ${Buffer.byteLength(text, 'latin1')} >>\nstream\n${text}\nendstream`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]
    let body = '%PDF-1.4\n'
    const offsets: number[] = []
    objects.forEach((object, index) => {
        offsets.push(Buffer.byteLength(body, 'latin1'))
        body += `${index + 1} 0 obj\n${object}\nendobj\n`
    })
    const xref = Buffer.byteLength(body, 'latin1')
    body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`
    body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
    return Buffer.from(body, 'latin1')
}

const crcTable = Array.from(
    {
        length: 256,
    },
    (_, n) => {
        let c = n
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
        return c >>> 0
    },
)
const crc = (bytes: Buffer) => {
    let c = 0xffffffff
    for (const byte of bytes) c = (crcTable[(c ^ byte) & 0xff] as number) ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([
        Buffer.from(type, 'latin1'),
        data,
    ])
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([
        length,
        body,
        sum,
    ])
}

/** A grey page image (A4 proportions) with dark bands where lines of text would be: a CV's first page, roughly. */
export function pngOf(width = 240, height = 340): Buffer {
    const rows: Buffer[] = []
    for (let y = 0; y < height; y++) {
        const row = Buffer.alloc(1 + width * 3, 0xff)
        row[0] = 0
        const line = y > 24 && y % 14 < 4 && y < height - 24
        if (line) for (let x = 24; x < width - (y % 28 < 14 ? 24 : 70); x++) row.fill(0x40, 1 + x * 3, 4 + x * 3)
        rows.push(row)
    }
    const header = Buffer.alloc(13)
    header.writeUInt32BE(width, 0)
    header.writeUInt32BE(height, 4)
    header[8] = 8
    header[9] = 2
    return Buffer.concat([
        Buffer.from([
            0x89,
            0x50,
            0x4e,
            0x47,
            0x0d,
            0x0a,
            0x1a,
            0x0a,
        ]),
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(Buffer.concat(rows))),
        chunk('IEND', Buffer.alloc(0)),
    ])
}
