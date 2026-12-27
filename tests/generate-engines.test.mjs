/** Helpers for mirroring support.json into DSH bundle install requirements. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { dshRangeFromSupport, syncBundleEngines } from '../scripts/generate-engines.mjs'

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-engines-'))
  for (const [relativePath, value] of Object.entries(files)) {
    const path = join(root, relativePath)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`)
  }
  return root
}

function bundlePackage(extra = {}) {
  return {
    name: '@example/dsh-bundle',
    version: '1.0.0',
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    ...extra,
  }
}

test('normalizes the exact and caret ranges understood by the runtime matcher', () => {
  assert.equal(dshRangeFromSupport({ dsh: { supportedRange: ' ^0.4.0-alpha.1 ' } }), '^0.4.0-alpha.1')
  assert.equal(dshRangeFromSupport({ dsh: { supportedRange: '0.4.0' } }), '0.4.0')
  assert.equal(dshRangeFromSupport({ dsh: { supportedRange: '^0.4.0+build.1' } }), '^0.4.0+build.1')
  assert.throws(() => dshRangeFromSupport({}), /non-empty string/u)
  assert.throws(() => dshRangeFromSupport({ dsh: { supportedRange: '>=0.4.0 <0.5.0' } }), /exact version or caret range/u)
  assert.throws(() => dshRangeFromSupport({ dsh: { supportedRange: '^banana' } }), /exact version or caret range/u)
})

test('generates engines.dsh for bundles, preserves other engines and ignores libraries', () => {
  const root = fixture({
    'packages/bundle/package.json': bundlePackage({ engines: { node: '>=22' }, scripts: { test: 'vitest' } }),
    'packages/bundle/support.json': { dsh: { baseline: '0.4.0-alpha.1', supportedRange: '^0.4.0-alpha.1' } },
    'libs/library/package.json': { name: '@example/library', version: '1.0.0' },
  })
  try {
    const drift = syncBundleEngines(root)
    assert.deepEqual(drift.map(entry => entry.expected), ['^0.4.0-alpha.1'])
    const manifest = JSON.parse(readFileSync(join(root, 'packages/bundle/package.json'), 'utf8'))
    assert.deepEqual(manifest.engines, { node: '>=22', dsh: '^0.4.0-alpha.1' })
    assert.equal(manifest.scripts.test, 'vitest')
    assert.equal(JSON.parse(readFileSync(join(root, 'libs/library/package.json'), 'utf8')).engines, undefined)
    assert.deepEqual(syncBundleEngines(root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('adds a new engines object and keeps generation idempotent', () => {
  const root = fixture({
    'packages/bundle/package.json': bundlePackage(),
    'packages/bundle/support.json': { dsh: { baseline: '0.3.0', supportedRange: '^0.3.0' } },
  })
  try {
    syncBundleEngines(root)
    const path = join(root, 'packages/bundle/package.json')
    const first = readFileSync(path, 'utf8')
    assert.deepEqual(JSON.parse(first).engines, { dsh: '^0.3.0' })
    assert.ok(first.endsWith('}\n'))
    assert.deepEqual(syncBundleEngines(root), [])
    assert.equal(readFileSync(path, 'utf8'), first)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('check mode reports drift without writing and update mode repairs it', () => {
  const root = fixture({
    'packages/bundle/package.json': bundlePackage({ engines: { dsh: '^0.3.0' } }),
    'packages/bundle/support.json': { dsh: { baseline: '0.4.0', supportedRange: '^0.4.0' } },
  })
  try {
    const stale = syncBundleEngines(root, { check: true })
    assert.deepEqual(stale.map(entry => [entry.key, entry.declared, entry.expected]), [
      ['packages/bundle', '^0.3.0', '^0.4.0'],
    ])
    assert.equal(JSON.parse(readFileSync(join(root, 'packages/bundle/package.json'), 'utf8')).engines.dsh, '^0.3.0')
    syncBundleEngines(root)
    assert.deepEqual(syncBundleEngines(root, { check: true }), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('runtime-probed bundles omit engines.dsh and remove a stale generated gate', () => {
  const root = fixture({
    'packages/bundle/package.json': bundlePackage({ engines: { node: '>=22', dsh: '^0.3.0-rc.2' } }),
    'packages/bundle/support.json': {
      dsh: { baseline: '0.3.0-rc.2', supportedRange: '^0.3.0-rc.2', runtimeProbed: true },
    },
  })
  try {
    const path = join(root, 'packages/bundle/package.json')
    const stale = syncBundleEngines(root, { check: true })
    assert.deepEqual(stale.map(entry => [entry.declared, entry.expected]), [['^0.3.0-rc.2', undefined]])
    assert.equal(JSON.parse(readFileSync(path, 'utf8')).engines.dsh, '^0.3.0-rc.2')
    syncBundleEngines(root)
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).engines, { node: '>=22' })
    assert.deepEqual(syncBundleEngines(root), [])

    const onlyDsh = fixture({
      'packages/bundle/package.json': bundlePackage({ engines: { dsh: '^0.3.0-rc.2' } }),
      'packages/bundle/support.json': {
        dsh: { baseline: '0.3.0-rc.2', supportedRange: '^0.3.0-rc.2', runtimeProbed: true },
      },
    })
    try {
      syncBundleEngines(onlyDsh)
      assert.equal(JSON.parse(readFileSync(join(onlyDsh, 'packages/bundle/package.json'), 'utf8')).engines, undefined)
    } finally {
      rmSync(onlyDsh, { recursive: true, force: true })
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('rejects bundles without support metadata or invalid engines fields', () => {
  const missing = fixture({ 'packages/bundle/package.json': bundlePackage() })
  const invalid = fixture({
    'packages/bundle/package.json': bundlePackage({ engines: ['node'] }),
    'packages/bundle/support.json': { dsh: { baseline: '0.4.0', supportedRange: '^0.4.0' } },
  })
  try {
    assert.throws(() => syncBundleEngines(missing), /has no support\.json/u)
    assert.throws(() => syncBundleEngines(invalid), /engines must be an object/u)
  } finally {
    rmSync(missing, { recursive: true, force: true })
    rmSync(invalid, { recursive: true, force: true })
  }
})
