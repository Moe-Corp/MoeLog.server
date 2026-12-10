/**
 * Fails when a third-party package is under a license that AGPL-3.0 cannot be
 * combined with (#3).
 *
 * The server is AGPL-3.0. A permissive license, a weak copyleft one or GPL-3.0
 * can all be part of an AGPL-3.0 work; GPL-2.0-only, a proprietary license or
 * no license at all cannot. Every package in bun.lock is checked, dev tools
 * included: the dashboard bundles packages that are only devDependencies.
 *
 *   bun run licenses
 *
 * Reads the license from each installed package.json, so it runs after
 * `bun install`. Packages for other platforms (esbuild, rollup and the like
 * ship one binary per OS) are not installed and are skipped.
 */
import { readdirSync } from 'node:fs'

/** SPDX identifiers that can be part of an AGPL-3.0 work. */
const ALLOWED = new Set([
  // permissive
  'MIT',
  'MIT-0',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
  'Zlib',
  // weak copyleft
  'MPL-2.0',
  'LGPL-2.1-only',
  'LGPL-2.1-or-later',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  // strong copyleft: "or later" lets GPL-2.0 be taken as GPL-3.0
  'GPL-2.0-or-later',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
  'AGPL-3.0-only',
  'AGPL-3.0-or-later',
])

/**
 * Packages reviewed by hand, with the reason they are acceptable anyway. Keyed
 * by package name, so a new version of a reviewed package passes as well.
 */
const EXCEPTIONS: Record<string, string> = {}

/** Deprecated SPDX forms, still common in package.json files. */
const DEPRECATED: Record<string, string> = {
  'GPL-2.0': 'GPL-2.0-only',
  'GPL-2.0+': 'GPL-2.0-or-later',
  'GPL-3.0': 'GPL-3.0-only',
  'GPL-3.0+': 'GPL-3.0-or-later',
  'LGPL-2.1': 'LGPL-2.1-only',
  'LGPL-2.1+': 'LGPL-2.1-or-later',
  'LGPL-3.0': 'LGPL-3.0-only',
  'LGPL-3.0+': 'LGPL-3.0-or-later',
  'AGPL-3.0': 'AGPL-3.0-only',
  'AGPL-3.0+': 'AGPL-3.0-or-later',
}

/**
 * Evaluates an SPDX expression: `OR` passes if either side does, `AND` only if
 * both do, and `AND` binds tighter. `X WITH exception` is judged on X alone: a
 * license exception only ever adds permissions.
 */
export function allowed(expression: string): boolean {
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? []
  let i = 0

  const primary = (): boolean => {
    const token = tokens[i++]
    if (token === '(') {
      const value = or()
      i++ // ')'
      return value
    }
    if (tokens[i] === 'WITH') i += 2
    const id = token ?? ''
    return ALLOWED.has(DEPRECATED[id] ?? id)
  }
  const and = (): boolean => {
    let value = primary()
    while (tokens[i] === 'AND') {
      i++
      value = primary() && value
    }
    return value
  }
  const or = (): boolean => {
    let value = and()
    while (tokens[i] === 'OR') {
      i++
      value = and() || value
    }
    return value
  }

  return tokens.length > 0 && or()
}

/** The license field in every shape npm has accepted over the years. */
function licenseOf(pkg: Record<string, unknown>): string | null {
  const field = pkg['license'] ?? pkg['licenses']
  if (typeof field === 'string') return field
  const type = (x: unknown) => (x as { type?: string } | null)?.type
  if (Array.isArray(field)) return field.map(type).filter(Boolean).join(' OR ') || null
  return type(field) ?? null
}

if (import.meta.main) await audit()

async function audit(): Promise<void> {
  const lock = (await import('../bun.lock', { with: { type: 'jsonc' } })).default as {
    packages: Record<string, [string, ...unknown[]]>
  }

  // Bun's isolated installs keep each package in node_modules/.bun/<name>@<version>,
  // with "/" as "+" and a hash suffix when peer dependencies tell copies apart.
  const store = 'node_modules/.bun'
  const dirs = readdirSync(store)

  const byLicense = new Map<string, number>()
  const failures: string[] = []
  let skipped = 0

  for (const [id] of Object.values(lock.packages)) {
    const at = id.lastIndexOf('@')
    const name = id.slice(0, at)
    if (id.slice(at + 1).startsWith('workspace:')) continue

    const flat = id.replace('/', '+')
    const dir = dirs.find((d) => d === flat || d.startsWith(`${flat}+`))
    if (!dir) {
      skipped++
      continue
    }

    const pkg = await Bun.file(`${store}/${dir}/node_modules/${name}/package.json`).json()
    const license = licenseOf(pkg)
    byLicense.set(license ?? '(none)', (byLicense.get(license ?? '(none)') ?? 0) + 1)

    if (license && allowed(license)) continue
    if (name in EXCEPTIONS) {
      console.log(`  ~ ${id}  ${license ?? '(none)'}  reviewed: ${EXCEPTIONS[name]}`)
      continue
    }
    failures.push(`  ✗ ${id}  ${license ?? 'no license field'}`)
  }

  const checked = [...byLicense.values()].reduce((a, b) => a + b, 0)
  console.log(`${checked} packages checked, ${skipped} for other platforms skipped\n`)
  for (const [license, count] of [...byLicense].sort((a, b) => b[1] - a[1])) {
    console.log(`${String(count).padStart(5)}  ${license}`)
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} package(s) under a license AGPL-3.0 cannot include:\n`)
    console.error(failures.join('\n'))
    console.error('\nReplace the package, or review it and add it to EXCEPTIONS in scripts/license-audit.ts.')
    process.exit(1)
  }
  console.log('\nEvery license is compatible with AGPL-3.0.')
}
