import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, it } from 'node:test'

const ROOT = resolve(import.meta.dirname, '..', '..', '..')

function declaredCompatFeatures(packageDir) {
  const features = new Set()
  for (const relative of ['src/client/compat.client.ts', 'src/compat.host.ts']) {
    const file = join(packageDir, relative)
    if (!existsSync(file)) continue
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(/"([a-z0-9-]+)":\s*\{\s*policy:/gu)) features.add(match[1])
  }
  return features
}

function scenarioFiles(directory) {
  if (!existsSync(directory)) return []
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...scenarioFiles(path))
    else if (entry.name.endsWith('.spec.mjs') || entry.name.endsWith('.spec.js')) files.push(path)
  }
  return files.sort()
}

describe('real-DSH scenario coverage', () => {
  it('covers every declared compat feature with at least one tests/dsh scenario', async () => {
    const problems = []
    for (const group of ['packages', 'libs', 'tools']) {
      const groupDir = join(ROOT, group)
      if (!existsSync(groupDir)) continue
      for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue
        const packageDir = join(groupDir, entry.name)
        if (!existsSync(join(packageDir, 'support.json'))) continue
        const required = declaredCompatFeatures(packageDir)
        if (required.size === 0) continue
        const covered = new Set()
        for (const file of scenarioFiles(join(packageDir, 'tests', 'dsh'))) {
          const module = await import(pathToFileURL(file).href)
          const scenario = module.default
          if (scenario === undefined || typeof scenario.id !== 'string' || typeof scenario.run !== 'function') {
            problems.push(`${file}: scenario must export id and run()`)
            continue
          }
          const scope = scenario.scope ?? 'supported'
          if (!['supported', 'unsupported', 'all'].includes(scope)) {
            problems.push(`${file}: scenario scope must be supported, unsupported or all`)
            continue
          }
          // Negative-only scenarios prove graceful degradation; they are not
          // evidence that a feature works on the supported range.
          if (scope === 'unsupported') continue
          if (typeof scenario.feature === 'string') covered.add(scenario.feature)
          for (const feature of scenario.covers ?? []) covered.add(feature)
        }
        const missing = [...required].filter(feature => !covered.has(feature)).sort()
        if (missing.length > 0) {
          problems.push(`${group}/${entry.name}: missing tests/dsh scenario coverage for ${missing.join(', ')}`)
        }
      }
    }
    assert.deepEqual(problems, [])
  })
})
