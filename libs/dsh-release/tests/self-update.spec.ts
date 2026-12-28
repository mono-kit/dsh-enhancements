import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_REGISTRY, checkSelfUpdate, installSelfUpdate } from '../src/index.ts'

const identity = { packageName: '@monozx/example-plugin', installedVersion: '1.0.0' }
const fetchPack = () => vi.fn(async (url: string) => {
  if (url.includes('registry.npmjs.org')) {
    return {
      ok: true, status: 200, json: async () => ({
        name: identity.packageName,
        'dist-tags': { latest: '1.2.0' },
        versions: { '1.2.0': { name: identity.packageName, version: '1.2.0', dsh: { bundle: { patch: './cordis.patch.yml' } } } },
      }),
    }
  }
  return { ok: true, status: 200, json: async () => ({ dsh: { supportedRange: '^0.4.0-alpha.1' } }) }
})

function ctx(manager: unknown, serviceName = 'remote:pluginManager') {
  return { get: (name: string) => name === serviceName ? manager : undefined }
}

describe('shared self-update helpers', () => {
  it.each(['remote:pluginManager', 'remote.pluginManager'])(
    'checks a package identity through %s and plugin manager updatability',
    async serviceName => {
      const fetch = fetchPack()
      const manager = { listBundles: vi.fn(async () => ({ ok: true, value: [{ name: identity.packageName, update: 'registry' }] })) }
      const result = await checkSelfUpdate(ctx(manager, serviceName), '0.4.0-alpha.1', identity, { fetch })
      expect(result).toEqual({
        status: 'available', installed: '1.0.0',
        candidate: { version: '1.2.0', registry: DEFAULT_REGISTRY },
      })
      expect(manager.listBundles).toHaveBeenCalledOnce()
    },
  )

  it.each(['remote:pluginManager', 'remote.pluginManager'])(
    'installs through %s using the caller identity',
    async serviceName => {
      const updateBundle = vi.fn(async () => ({
        ok: true, value: { step: 'install', to: '1.2.0', result: { application: 'applied' } },
      }))
      await expect(installSelfUpdate(ctx({ updateBundle }, serviceName), identity, {
        version: '1.2.0', registry: DEFAULT_REGISTRY,
      })).resolves.toEqual({ ok: true, restartRequired: false })
      expect(updateBundle).toHaveBeenCalledWith(identity.packageName, '1.2.0', { registry: DEFAULT_REGISTRY })
    },
  )

  it('falls back to the legacy spelling when the colon lookup throws', async () => {
    const fetch = fetchPack()
    const manager = { listBundles: vi.fn(async () => ({ ok: true, value: [{ name: identity.packageName, update: 'registry' }] })) }
    const get = vi.fn((name: string) => {
      if (name === 'remote:pluginManager') throw new Error('service access rejected')
      return name === 'remote.pluginManager' ? manager : undefined
    })
    await expect(checkSelfUpdate({ get }, '0.4.0-alpha.1', identity, { fetch })).resolves.toMatchObject({
      status: 'available', candidate: { version: '1.2.0', registry: DEFAULT_REGISTRY },
    })
    expect(manager.listBundles).toHaveBeenCalledOnce()
  })
})
