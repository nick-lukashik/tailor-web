// The web's API types from tailor-api-gateway's OpenAPI document (D-180): no hand copy of any
// service's schema. The document is kept at e2e/mock-api/openapi.json (the mock serves that same
// contract, and CI needs no sibling checkout); src/lib/api/schema.d.ts is generated from it.
//   pnpm api:types                                         # regenerate from the kept document
//   pnpm api:types ../tailor-api-gateway/openapi.json      # take the gateway's document, then regenerate
//   OPENAPI_URL=file:///…/tailor-api-gateway/openapi.json pnpm api:types
//   OPENAPI_URL=http://localhost:4001/openapi.json pnpm api:types   # a running gateway
//   pnpm api:types -- --check                              # fail if the committed types are stale
// OPENAPI_URL may also be set in .env.local. openapi-typescript needs the TypeScript 5 JS API,
// which TypeScript 7 (the project's compiler) no longer ships, so it runs pinned through `pnpm dlx`.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

const KEPT = 'e2e/mock-api/openapi.json'
const args = process.argv.slice(2).filter(arg => arg !== '--')
const flags = args.filter(arg => arg.startsWith('--'))
const source = args.find(arg => !arg.startsWith('--')) ?? (process.env.OPENAPI_URL || '')
const output = 'src/lib/api/schema.d.ts'

const run = (command, args) => {
    const result = spawnSync(command, args, {
        stdio: 'inherit',
    })
    if (result.status !== 0) process.exit(result.status ?? 1)
}

async function read(from) {
    if (/^https?:\/\//.test(from)) {
        const response = await fetch(from)
        if (!response.ok) throw new Error(`${from}: HTTP ${response.status}`)
        return response.text()
    }
    return readFileSync(from.startsWith('file:') ? fileURLToPath(from) : from, 'utf8')
}

if (source && !flags.includes('--check')) {
    const document = JSON.parse(await read(source))
    if (document.info?.title !== 'tailor-api-gateway') throw new Error(`${source} is not tailor-api-gateway's document`)
    writeFileSync(KEPT, `${JSON.stringify(document, null, 4)}\n`)
    // The kept copy is formatted as the repo formats JSON, so a pull without changes leaves no diff.
    run('pnpm', [
        'exec',
        'biome',
        'format',
        '--write',
        KEPT,
    ])
    console.log(`${source} -> ${KEPT}`)
}

console.log(`openapi-typescript ${KEPT} -> ${output}`)
run('pnpm', [
    '--package=openapi-typescript@7.13.0',
    '--package=typescript@5.9.3',
    'dlx',
    'openapi-typescript',
    KEPT,
    '--output',
    output,
    ...flags,
])
