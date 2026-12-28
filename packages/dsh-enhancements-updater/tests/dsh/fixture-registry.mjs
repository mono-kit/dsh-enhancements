/** Deterministic npm registry fixtures for the real-DSH updater scenarios. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const SIDECHAT_PACKAGE = '@monozx/dsh-sidechat-enhancements'
export const SIDECHAT_FIXTURE_VERSION = '0.4.0-fixture.1'
export const SIDECHAT_HISTORICAL_VERSION = '9.9.9'
export const GENERIC_PACKAGE = 'dsh-plugin-message-history'
export const GENERIC_INSTALLED_VERSION = '1.0.5'
export const GENERIC_UPDATE_VERSION = '2.0.0'

/** The fixture accepts both DSH lines the runtime-probed updater is tested on. */
const FIXTURE_ENGINES = '^0.3.0-rc.2 || ^0.4.0-rc.1'

function dshLine(version) {
  const match = /^v?(\d+)\.(\d+)\./u.exec(version)
  if (match === null) throw new Error(`invalid DSH version: ${version}`)
  return `${Number(match[1])}.${Number(match[2])}`
}

/** Build one installable no-op DSH bundle and its npm integrity fields. */
function buildFixture({ name, version, title, kind, declaresEngines = true }) {
  const work = mkdtempSync(join(tmpdir(), 'dsh-updater-fixture-'))
  try {
    const packageDir = join(work, 'package')
    mkdirSync(join(packageDir, 'locale'), { recursive: true })
    const rowId = `monozx-updater-fixture-${kind}-${version.replaceAll(/[^a-zA-Z0-9]+/gu, '-')}`
    const manifest = {
      name,
      version,
      type: 'module',
      description: `Deterministic ${title} fixture for the updater compatibility scenario.`,
      license: 'MIT',
      exports: { '.': './index.js', './package.json': './package.json' },
      files: ['index.js', 'cordis.patch.yml', 'locale/en.json'],
      dsh: { bundle: { patch: './cordis.patch.yml' } },
      ...declaresEngines ? { engines: { dsh: FIXTURE_ENGINES } } : {},
    }
    writeFileSync(join(packageDir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    writeFileSync(join(packageDir, 'index.js'), [
      `export const name = ${JSON.stringify(rowId)}`,
      'export function apply() {}',
      '',
    ].join('\n'))
    writeFileSync(join(packageDir, 'cordis.patch.yml'), [
      '- insert:',
      `    - id: ${rowId}`,
      `      name: '${name}'`,
      '',
    ].join('\n'))
    writeFileSync(join(packageDir, 'locale', 'en.json'), `${JSON.stringify({
      meta: { title, description: manifest.description },
    }, null, 2)}\n`)
    const tarPath = join(work, 'fixture.tgz')
    execFileSync('tar', ['-czf', tarPath, '-C', work, 'package'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    })
    const bytes = readFileSync(tarPath)
    return {
      manifest,
      bytes,
      shasum: createHash('sha1').update(bytes).digest('hex'),
      integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

/**
 * Start an isolated npm registry that serves the whitelisted sidechat fixture,
 * a generic third-party update fixture, and the temporary profile's `.npmrc`.
 * The whitelisted package either has a line-tagged install candidate or none.
 *
 * @param options - Temporary DSH home, running DSH version, and whether the
 *   sidechat fixture publishes a `dsh-<major>.<minor>` dist-tag.
 * @returns The registry URL, recorded requests, fixture versions and closer.
 */
export async function startFixtureRegistry({
  dshHome, dshVersion, publishSidechatLineTag,
}) {
  const line = dshLine(dshVersion)
  const sidechat = buildFixture({
    name: SIDECHAT_PACKAGE,
    version: SIDECHAT_FIXTURE_VERSION,
    title: 'Side chat enhancements',
    kind: 'sidechat',
  })
  // A newer historical release without engines.dsh is what DSH's generic
  // version listing accepts; the whitelist must keep it from replacing the
  // installed line-tagged release.
  const sidechatHistorical = buildFixture({
    name: SIDECHAT_PACKAGE,
    version: SIDECHAT_HISTORICAL_VERSION,
    title: 'Side chat enhancements',
    kind: 'sidechat-historical',
    declaresEngines: false,
  })
  const genericOld = buildFixture({
    name: GENERIC_PACKAGE,
    version: GENERIC_INSTALLED_VERSION,
    title: 'Message history',
    kind: 'generic',
  })
  const genericNew = buildFixture({
    name: GENERIC_PACKAGE,
    version: GENERIC_UPDATE_VERSION,
    title: 'Message history',
    kind: 'generic',
  })
  const requests = []
  const tarballs = new Map()
  const documents = new Map()
  const server = createServer((request, response) => {
    let path
    try {
      path = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname)
    } catch {
      response.statusCode = 400
      response.end('invalid URL')
      return
    }
    requests.push(path)
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.statusCode = 405
      response.end('method not allowed')
      return
    }
    const key = path.replace(/^\/+|\/+$/gu, '')
    const document = documents.get(key)
    if (document !== undefined) {
      const body = Buffer.from(JSON.stringify(document))
      response.setHeader('content-type', 'application/json')
      response.setHeader('content-length', String(body.length))
      response.end(request.method === 'HEAD' ? undefined : body)
      return
    }
    const tarball = tarballs.get(path)
    if (tarball !== undefined) {
      response.setHeader('content-type', 'application/octet-stream')
      response.setHeader('content-length', String(tarball.length))
      response.end(request.method === 'HEAD' ? undefined : tarball)
      return
    }
    response.statusCode = 404
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({ error: 'not found' }))
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (address === null || typeof address === 'string') {
    server.close()
    throw new Error('fixture registry did not expose a TCP port')
  }
  const baseUrl = `http://127.0.0.1:${address.port}/`
  const documentOf = (fixture, tags) => {
    const tarballPath = `/tarballs/${fixture.manifest.name}/${fixture.manifest.version}.tgz`
    tarballs.set(tarballPath, fixture.bytes)
    const manifest = {
      ...fixture.manifest,
      dist: {
        tarball: `${baseUrl}tarballs/${encodeURIComponent(fixture.manifest.name)}/${fixture.manifest.version}.tgz`,
        shasum: fixture.shasum,
        integrity: fixture.integrity,
      },
    }
    return {
      _id: fixture.manifest.name,
      name: fixture.manifest.name,
      'dist-tags': tags,
      versions: { [fixture.manifest.version]: manifest },
      time: { [fixture.manifest.version]: new Date().toISOString() },
    }
  }
  const sidechatTags = { latest: SIDECHAT_HISTORICAL_VERSION }
  if (publishSidechatLineTag) sidechatTags[`dsh-${line}`] = SIDECHAT_FIXTURE_VERSION
  const sidechatDocument = documentOf(sidechat, sidechatTags)
  Object.assign(sidechatDocument.versions, documentOf(sidechatHistorical, {}).versions)
  documents.set(SIDECHAT_PACKAGE, sidechatDocument)
  const genericDocument = documentOf(genericOld, { latest: GENERIC_UPDATE_VERSION })
  Object.assign(genericDocument.versions, documentOf(genericNew, {}).versions)
  documents.set(GENERIC_PACKAGE, genericDocument)

  const profileDir = join(dshHome, 'profiles', 'web')
  const npmrcPath = join(profileDir, '.npmrc')
  const previousNpmrc = existsSync(npmrcPath) ? readFileSync(npmrcPath, 'utf8') : undefined
  const prefix = previousNpmrc === undefined || previousNpmrc.length === 0
    ? ''
    : previousNpmrc.endsWith('\n') ? previousNpmrc : `${previousNpmrc}\n`
  writeFileSync(npmrcPath, `${prefix}registry=${baseUrl}\n`)

  let closed = false
  return {
    url: baseUrl,
    requests,
    line,
    version: SIDECHAT_FIXTURE_VERSION,
    packuments: documents,
    async close() {
      if (closed) return
      closed = true
      if (previousNpmrc === undefined) rmSync(npmrcPath, { force: true })
      else writeFileSync(npmrcPath, previousNpmrc)
      server.closeAllConnections?.()
      await new Promise(resolve => { server.close(() => { resolve() }) })
    },
  }
}
