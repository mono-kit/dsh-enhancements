#!/usr/bin/env node
/**
 * Mirror each DSH bundle's runtime support policy into `engines.dsh`.
 *
 * Source of truth: packages/<name>/support.json's `dsh.supportedRange`.
 * DSH reads `engines.dsh` before installing or offering an update, while the
 * plugin's own update notice reads `support.json`; keeping both values equal
 * gives install-time gating and in-plugin update hints the same boundary.
 * A bundle that explicitly sets `dsh.runtimeProbed` is a deliberate exception:
 * its code feature-probes the host, so its `engines.dsh` must stay absent.
 *
 * Run with `--check` to fail when a generated manifest field is stale.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { discoverWorkspacePackages } from './upstream-ledger-layout.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u

/**
 * Read the one range both DSH and this repository's runtime matcher understand.
 * The matcher in `@monozx/dsh-release` accepts exact versions and caret ranges
 * only, so a broader semver range must not silently become an install gate.
 * @param support - parsed support.json.
 * @param label - file label for diagnostics.
 * @returns the normalized range string.
 */
export function dshRangeFromSupport(support, label = 'support.json') {
  const range = support?.dsh?.supportedRange
  if (typeof range !== 'string' || range.trim() === '') {
    throw new Error(`${label}: dsh.supportedRange must be a non-empty string`)
  }
  const trimmed = range.trim()
  const caret = trimmed.startsWith('^')
  const body = (caret ? trimmed.slice(1) : trimmed).trim()
  if (!SEMVER.test(body)) {
    throw new Error(`${label}: dsh.supportedRange must be an exact version or caret range, got ${JSON.stringify(range)}`)
  }
  return caret ? `^${body}` : body
}

/**
 * Generate the DSH install-time requirement for every workspace DSH bundle.
 * Non-bundle packages are ignored; other `engines` entries are preserved.
 * @param root - repository root.
 * @param options - `check` reports drift without writing manifests.
 * @returns changed or stale bundle records; empty when everything is current.
 */
export function syncBundleEngines(root = ROOT, options = {}) {
  const { check = false } = options
  const drift = []
  for (const pkg of discoverWorkspacePackages(root)) {
    const manifest = JSON.parse(readFileSync(pkg.manifestPath, 'utf8'))
    if (manifest.dsh?.bundle === undefined) continue
    const supportPath = join(pkg.dir, 'support.json')
    if (!existsSync(supportPath)) {
      throw new Error(`${pkg.key}: DSH bundle has no support.json`)
    }
    const support = JSON.parse(readFileSync(supportPath, 'utf8'))
    const range = dshRangeFromSupport(support, `${pkg.key}/support.json`)
    const runtimeProbed = support?.dsh?.runtimeProbed === true
    const engines = manifest.engines === undefined ? {} : manifest.engines
    if (typeof engines !== 'object' || engines === null || Array.isArray(engines)) {
      throw new Error(`${pkg.key}/package.json: engines must be an object`)
    }
    const expected = runtimeProbed ? undefined : range
    if (engines.dsh === expected) continue
    drift.push({
      key: pkg.key,
      manifestPath: pkg.manifestPath,
      declared: engines.dsh,
      expected,
    })
    if (check) continue
    const nextEngines = { ...engines }
    if (expected === undefined) delete nextEngines.dsh
    else nextEngines.dsh = expected
    if (Object.keys(nextEngines).length === 0) delete manifest.engines
    else manifest.engines = nextEngines
    writeFileSync(pkg.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  }
  return drift
}

function main(argv = process.argv.slice(2)) {
  const check = argv.includes('--check')
  const unknown = argv.filter(argument => argument !== '--check')
  if (unknown.length > 0) {
    console.error(`generate-engines: unknown option: ${unknown[0]}`)
    return 2
  }
  try {
    const drift = syncBundleEngines(ROOT, { check })
    if (check) {
      for (const entry of drift) {
        const expected = entry.expected === undefined ? 'omitted (runtimeProbed)' : JSON.stringify(entry.expected)
        console.error(`generate-engines: ${entry.key}/package.json engines.dsh is ${JSON.stringify(entry.declared ?? null)}, expected ${expected} from support.json`)
      }
      if (drift.length > 0) {
        console.error('generate-engines: run `pnpm run gen:engines` to refresh the DSH install requirements')
        return 1
      }
      console.log('generate-engines: every DSH bundle manifest matches support.json')
      return 0
    }
    for (const entry of drift) {
      console.log(`generate-engines: ${entry.key}/package.json engines.dsh = ${entry.expected ?? '(omitted by runtimeProbed)'}`)
    }
    if (drift.length === 0) console.log('generate-engines: every DSH bundle manifest matches support.json')
    return 0
  } catch (error) {
    console.error(`generate-engines: ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }
}

if (process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main()
}
