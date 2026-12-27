/** Pure whitelist inspection, candidate selection, action execution and dismissal. */
import { describe, expect, it, vi } from 'vitest'
import {
  actionSignature,
  dshLine,
  dismissHub,
  executeHubAction,
  failureText,
  inspectManagedPlugins,
  installSpecFor,
  isHubDismissed,
  pickUpdateCandidate,
  pluginManagerOf,
  readRunningDshVersion,
  resolveDistTagVersion,
  type HubStorage,
  type ManagedPlugin,
  type PluginManagerLike,
} from '../src/client/hub.ts'
import { PLUGIN_ID } from '../src/types.ts'

const ENTRY: ManagedPlugin = {
  packageName: '@monozx/dsh-sidechat-enhancements',
  installSpec: '@monozx/dsh-sidechat-enhancements@dsh-{line}',
  titleKey: 'sidechatTitle',
}

function memoryStorage(): HubStorage {
  const values = new Map<string, string>()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
  }
}

function ok<T>(value: T) {
  return { ok: true as const, value }
}

describe('hub compatibility helpers', () => {
  it('reads a running version, derives its line, and fills install-spec templates', () => {
    const ctx = {
      get: (name: string) => name === 'modules'
        ? { manifest: { release: { version: '0.4.0-alpha.1' } } }
        : undefined,
    }
    expect(readRunningDshVersion(ctx)).toBe('0.4.0-alpha.1')
    expect(readRunningDshVersion({ get: () => undefined })).toBeUndefined()
    expect(readRunningDshVersion({ get: () => { throw new Error('unavailable') } })).toBeUndefined()
    expect(dshLine('0.3.0-rc.2')).toBe('0.3')
    expect(dshLine('v0.4.0-alpha.1')).toBe('0.4')
    expect(dshLine('not-a-version')).toBeUndefined()
    expect(dshLine(undefined)).toBeUndefined()
    expect(installSpecFor(ENTRY, '0.3.0-rc.2')).toBe('@monozx/dsh-sidechat-enhancements@dsh-0.3')
    expect(installSpecFor(ENTRY, undefined)).toBeUndefined()
    expect(installSpecFor({ ...ENTRY, installSpec: '@monozx/exact' }, undefined)).toBe('@monozx/exact')
  })

  it('falls back to the Web boot graph release when the modules service is opaque', () => {
    vi.stubGlobal('__DSH_BOOT__', { release: { version: '0.3.0-rc.2' } })
    try {
      expect(readRunningDshVersion({ get: () => undefined })).toBe('0.3.0-rc.2')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('finds the Plugin Manager remote only when listBundles is callable', () => {
    const manager = { listBundles: vi.fn() } as unknown as PluginManagerLike
    expect(pluginManagerOf({ get: name => name === 'remote:pluginManager' ? manager : undefined })).toBe(manager)
    expect(pluginManagerOf({ get: name => name === 'remote.pluginManager' ? manager : undefined })).toBe(manager)
    expect(pluginManagerOf({ get: () => ({}) })).toBeUndefined()
    expect(pluginManagerOf({ get: () => null })).toBeUndefined()
    expect(pluginManagerOf({ get: () => { throw new Error('missing') } })).toBeUndefined()
  })

  it('picks only the newest stable, compatible, non-deprecated bundle release', () => {
    const listing = {
      status: 'listed',
      registry: 'https://registry.npmjs.org/',
      versions: [
        { version: '0.4.0', bundle: true, incompatible: { 'engines.dsh': '^0.4.0-alpha.1' } },
        { version: '0.3.8', bundle: true, deprecated: 'old' },
        { version: '0.3.7-rc.1', bundle: true, prerelease: true },
        { version: '0.3.6', bundle: true },
        { version: '0.3.5', bundle: true, prerelease: false },
      ],
    }
    expect(pickUpdateCandidate(listing)).toEqual({
      version: '0.3.6',
      registry: 'https://registry.npmjs.org/',
    })
    expect(pickUpdateCandidate({ ...listing, registry: undefined })).toEqual({ version: '0.3.6' })
    expect(pickUpdateCandidate({ ...listing, versions: [] })).toBeUndefined()
    expect(pickUpdateCandidate({ ...listing, status: 'refused' })).toBeUndefined()
    expect(pickUpdateCandidate(undefined)).toBeUndefined()
  })
})

describe('inspectManagedPlugins', () => {
  it('uses the line policy for whitelisted plugins and DSH generic candidates for other installed plugins', async () => {
    const listVersions = vi.fn(async (name: string) => ok(name === ENTRY.packageName
      ? {
          status: 'listed',
          registry: 'https://registry.npmjs.org/',
          versions: [{ version: '0.3.5', bundle: true }],
        }
      : {
          status: 'listed',
          registry: 'https://registry.npmjs.org/',
          versions: [
            { version: '10.0.0', bundle: true, incompatible: { 'engines.dsh': '^0.5.0' } },
            { version: '9.1.0', bundle: true },
          ],
        }))
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: '@other/plugin', installed: true, availability: 'profile', update: 'registry', version: '9.0.0' },
        { name: ENTRY.packageName, installed: true, availability: 'profile', update: 'registry', version: '0.3.4' },
      ])),
      listVersions,
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike

    const result = await inspectManagedPlugins(manager, '0.3.0-rc.2', undefined, async () => '0.3.5')
    expect(listVersions).toHaveBeenCalledTimes(2)
    expect(listVersions).toHaveBeenCalledWith(ENTRY.packageName, {})
    expect(listVersions).toHaveBeenCalledWith('@other/plugin', {})
    expect(result.actions).toEqual([
      {
        kind: 'update',
        entry: ENTRY,
        installedVersion: '0.3.4',
        candidate: { version: '0.3.5', registry: 'https://registry.npmjs.org/' },
      },
      {
        kind: 'update',
        entry: { packageName: '@other/plugin', installSpec: '' },
        installedVersion: '9.0.0',
        candidate: { version: '9.1.0', registry: 'https://registry.npmjs.org/' },
      },
    ])
  })

  it('leaves uninstalled non-whitelisted plugins untouched and skips the updater itself', async () => {
    const listVersions = vi.fn(async () => ok({
      status: 'listed',
      registry: 'https://registry.npmjs.org/',
      versions: [{ version: '9.1.0', bundle: true }],
    }))
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: '@other/missing', installed: false, availability: 'missing', update: 'registry' },
        { name: PLUGIN_ID, installed: true, availability: 'profile', update: 'registry', version: '0.1.0' },
      ])),
      listVersions,
      installBundle: vi.fn(),
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike
    expect((await inspectManagedPlugins(manager, '0.3.0-rc.2', [])).actions).toEqual([])
    expect(listVersions).not.toHaveBeenCalled()
  })

  it('skips non-whitelisted installed plugins that DSH cannot update from the registry', async () => {
    const listVersions = vi.fn()
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: '@other/linked', installed: true, availability: 'profile', version: '1.0.0' },
      ])),
      listVersions,
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike
    expect((await inspectManagedPlugins(manager, '0.3.0-rc.2')).actions).toEqual([])
    expect(listVersions).not.toHaveBeenCalled()
  })

  it('offers an install spec for a missing whitelisted plugin using the running DSH line', async () => {
    const listVersions = vi.fn()
    const manager = {
      listBundles: vi.fn(async () => ok([])),
      listVersions,
      installBundle: vi.fn(),
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike

    const result = await inspectManagedPlugins(manager, '0.3.0-rc.2')
    expect(result.actions).toEqual([{
      kind: 'install',
      entry: ENTRY,
      spec: '@monozx/dsh-sidechat-enhancements@dsh-0.3',
    }])
    expect(listVersions).not.toHaveBeenCalled()
    expect((await inspectManagedPlugins(manager, undefined)).actions).toEqual([])
  })

  it('resolves the line dist-tag to an exact install version when inspect is available', async () => {
    const inspect = vi.fn(async () => ok({ status: 'accepted', name: ENTRY.packageName, version: '0.3.4' }))
    const manager = {
      listBundles: vi.fn(async () => ok([])),
      inspect,
      installBundle: vi.fn(),
    } as unknown as PluginManagerLike

    const result = await inspectManagedPlugins(manager, '0.3.0-rc.2')
    expect(inspect).toHaveBeenCalledExactlyOnceWith('@monozx/dsh-sidechat-enhancements@dsh-0.3', {})
    expect(result.actions).toEqual([{
      kind: 'install',
      entry: ENTRY,
      spec: '@monozx/dsh-sidechat-enhancements@0.3.4',
    }])
  })

  it('hides an install action when inspect refuses the line spec', async () => {
    const manager = {
      listBundles: vi.fn(async () => ok([])),
      inspect: vi.fn(async () => ok({ status: 'refused' })),
      installBundle: vi.fn(),
    } as unknown as PluginManagerLike
    expect((await inspectManagedPlugins(manager, '0.9.0')).actions).toEqual([])
  })

  it('skips installed packages that DSH cannot update from the registry', async () => {
    const listVersions = vi.fn()
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: ENTRY.packageName, installed: true, availability: 'profile', version: '0.3.4', update: undefined },
      ])),
      listVersions,
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike
    expect((await inspectManagedPlugins(manager, '0.3.0-rc.2')).actions).toEqual([])
    expect(listVersions).not.toHaveBeenCalled()
  })

  it('keeps later whitelist entries when one version lookup fails', async () => {
    const second: ManagedPlugin = {
      packageName: '@monozx/second',
      installSpec: '@monozx/second@dsh-{line}',
      titleKey: 'secondTitle',
    }
    const listVersions = vi.fn(async (name: string) => {
      if (name === ENTRY.packageName) throw new Error('registry down')
      return ok({ status: 'listed', registry: 'https://registry.npmjs.org/', versions: [{ version: '2.0.0', bundle: true }] })
    })
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: ENTRY.packageName, installed: true, availability: 'profile', update: 'registry', version: '0.3.4' },
        { name: second.packageName, installed: true, availability: 'profile', update: 'registry', version: '1.0.0' },
      ])),
      listVersions,
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike

    const result = await inspectManagedPlugins(
      manager,
      '0.3.0-rc.2',
      [ENTRY, second],
      async name => name === ENTRY.packageName ? '0.3.5' : '2.0.0',
    )
    expect(result.actions).toHaveLength(1)
    expect(result.actions[0]).toMatchObject({ kind: 'update', entry: second, candidate: { version: '2.0.0' } })
  })

  it('reports listBundles failures without inventing actions', async () => {
    const refused = await inspectManagedPlugins({
      listBundles: vi.fn(async () => ({ ok: false, error: { message: 'offline' } })),
    } as unknown as PluginManagerLike, '0.3.0-rc.2')
    expect(refused.actions).toEqual([])
    expect(refused.problem).toBe('offline')

    const thrown = await inspectManagedPlugins({
      listBundles: vi.fn(async () => { throw new Error('broken') }),
    } as unknown as PluginManagerLike, '0.3.0-rc.2')
    expect(thrown.actions).toEqual([])
    expect(thrown.problem).toBe('broken')
  })

  it('offers only the version named by the DSH-line tag, not a newer historically gated release', async () => {
    const listVersions = vi.fn(async () => ok({
      status: 'listed',
      registry: 'https://registry.npmjs.org/',
      versions: [
        // Published 0.4.0 predates generated engines.dsh, so DSH 0.3's own
        // listVersions can mark it compatible even though its support.json is not.
        { version: '0.4.0', bundle: true },
        { version: '0.3.5', bundle: true },
      ],
    }))
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: ENTRY.packageName, installed: true, availability: 'profile', update: 'registry', version: '0.3.4' },
      ])),
      listVersions,
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike

    const result = await inspectManagedPlugins(manager, '0.3.0-rc.2', undefined, async () => '0.3.5')
    expect(result.actions).toEqual([{
      kind: 'update',
      entry: ENTRY,
      installedVersion: '0.3.4',
      candidate: { version: '0.3.5', registry: 'https://registry.npmjs.org/' },
    }])
  })

  it('does not offer an update when the line tag still names the installed version', async () => {
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: ENTRY.packageName, installed: true, availability: 'profile', update: 'registry', version: '0.3.4' },
      ])),
      listVersions: vi.fn(async () => ok({
        status: 'listed',
        registry: 'https://registry.npmjs.org/',
        versions: [{ version: '0.4.0', bundle: true }],
      })),
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike
    expect((await inspectManagedPlugins(manager, '0.3.0-rc.2', undefined, async () => '0.3.4')).actions).toEqual([])
  })

  it('does not offer an update when the line tag cannot be resolved', async () => {
    const manager = {
      listBundles: vi.fn(async () => ok([
        { name: ENTRY.packageName, installed: true, availability: 'profile', update: 'registry', version: '0.3.4' },
      ])),
      listVersions: vi.fn(async () => ok({
        status: 'listed',
        registry: 'https://registry.npmjs.org/',
        versions: [{ version: '0.4.0', bundle: true }],
      })),
      updateBundle: vi.fn(),
    } as unknown as PluginManagerLike
    expect((await inspectManagedPlugins(manager, '0.3.0-rc.2', undefined, async () => undefined)).actions).toEqual([])
  })
})

describe('resolveDistTagVersion', () => {
  const fetchOf = (body: unknown, ok = true): Parameters<typeof resolveDistTagVersion>[2] =>
    async () => ({ ok, json: async () => body })

  it('reads the requested dist-tag from the registry document', async () => {
    await expect(resolveDistTagVersion(
      '@monozx/dsh-sidechat-enhancements',
      'dsh-0.3',
      fetchOf({ 'dist-tags': { 'dsh-0.3': '0.3.4', latest: '0.3.4' } }),
    )).resolves.toBe('0.3.4')
  })

  it('returns undefined for a missing tag, refused response, malformed body or thrown request', async () => {
    await expect(resolveDistTagVersion('@monozx/pkg', 'dsh-0.3', fetchOf({ 'dist-tags': {} }))).resolves.toBeUndefined()
    await expect(resolveDistTagVersion('@monozx/pkg', 'dsh-0.3', fetchOf({}, false))).resolves.toBeUndefined()
    await expect(resolveDistTagVersion('@monozx/pkg', 'dsh-0.3', fetchOf({ 'dist-tags': { 'dsh-0.3': 42 } }))).resolves.toBeUndefined()
    await expect(resolveDistTagVersion('@monozx/pkg', 'dsh-0.3', async () => { throw new Error('offline') })).resolves.toBeUndefined()
  })
})

describe('executeHubAction', () => {
  const INSTALL = {
    kind: 'install' as const,
    entry: ENTRY,
    spec: '@monozx/dsh-sidechat-enhancements@dsh-0.3',
  }
  const UPDATE = {
    kind: 'update' as const,
    entry: ENTRY,
    installedVersion: '0.3.4',
    candidate: { version: '0.3.5', registry: 'https://registry.npmjs.org/' },
  }

  it('installs through DSH and distinguishes applied from restart-required', async () => {
    const installBundle = vi.fn()
      .mockResolvedValueOnce(ok({ application: 'applied' }))
      .mockResolvedValueOnce(ok({ application: 'restart-required' }))
    const manager = { installBundle } as unknown as PluginManagerLike
    await expect(executeHubAction(manager, INSTALL)).resolves.toEqual({ ok: true, restartRequired: false })
    await expect(executeHubAction(manager, INSTALL)).resolves.toEqual({ ok: true, restartRequired: true })
    expect(installBundle).toHaveBeenNthCalledWith(1, INSTALL.spec, {})
    expect(installBundle).toHaveBeenNthCalledWith(2, INSTALL.spec, {})
  })

  it('updates through DSH with the registry returned by listVersions', async () => {
    const updateBundle = vi.fn(async () => ok({ step: 'install', result: { application: 'applied' } }))
    const manager = { updateBundle } as unknown as PluginManagerLike
    await expect(executeHubAction(manager, UPDATE)).resolves.toEqual({ ok: true, restartRequired: false })
    expect(updateBundle).toHaveBeenCalledExactlyOnceWith(
      ENTRY.packageName,
      '0.3.5',
      { registry: 'https://registry.npmjs.org/' },
    )
  })

  it('reports refused, failed, stopped and thrown operations with readable reasons', async () => {
    const failedInstall = await executeHubAction({
      installBundle: async () => ok({ application: 'failed', error: { diagnostic: 'install refused' } }),
    } as unknown as PluginManagerLike, INSTALL)
    expect(failedInstall).toEqual({ ok: false, restartRequired: false, error: 'install refused' })

    const stoppedUpdate = await executeHubAction({
      updateBundle: async () => ok({ step: 'check', result: { error: { diagnostic: 'incompatible' } } }),
    } as unknown as PluginManagerLike, UPDATE)
    expect(stoppedUpdate).toEqual({ ok: false, restartRequired: false, error: 'incompatible' })

    const failedUpdate = await executeHubAction({
      updateBundle: async () => ok({ step: 'install', result: { application: 'failed', error: { message: 'rolled back' } } }),
    } as unknown as PluginManagerLike, UPDATE)
    expect(failedUpdate).toEqual({ ok: false, restartRequired: false, error: 'rolled back' })

    const thrown = await executeHubAction({
      updateBundle: async () => { throw new Error('transport down') },
    } as unknown as PluginManagerLike, UPDATE)
    expect(thrown).toEqual({ ok: false, restartRequired: false, error: 'transport down' })

    const missing = await executeHubAction({} as unknown as PluginManagerLike, UPDATE)
    expect(missing.ok).toBe(false)
    expect(missing.error).toContain('unavailable in this DSH version')
  })
})

describe('hub dismissal and errors', () => {
  it('remembers dismissal only for the same DSH version and actionable set', () => {
    const storage = memoryStorage()
    const update = {
      kind: 'update' as const,
      entry: ENTRY,
      candidate: { version: '0.3.5', registry: 'https://registry.npmjs.org/' },
    }
    const install = {
      kind: 'install' as const,
      entry: { ...ENTRY, packageName: '@monozx/another' },
      spec: '@monozx/another@dsh-0.3',
    }
    const actions = [update, install] as const
    expect(isHubDismissed(actions, '0.3.0-rc.2', storage)).toBe(false)
    dismissHub(actions, '0.3.0-rc.2', storage)
    expect(isHubDismissed(actions, '0.3.0-rc.2', storage)).toBe(true)
    expect(isHubDismissed(actions, '0.3.1', storage)).toBe(false)
    expect(isHubDismissed([update], '0.3.0-rc.2', storage)).toBe(false)
    expect(actionSignature([update, install])).toBe(actionSignature([install, update]))

    storage.setItem('dsh-enhancements-updater:hub-dismissal', '{not json')
    expect(isHubDismissed(actions, '0.3.0-rc.2', storage)).toBe(false)
    expect(isHubDismissed(actions, '0.3.0-rc.2', undefined)).toBe(false)
  })

  it('formats errors from remote problems, exceptions and fallback text', () => {
    expect(failureText({ diagnostic: 'specific' }, 'fallback')).toBe('specific')
    expect(failureText({ message: 'message' }, 'fallback')).toBe('message')
    expect(failureText({ code: 'code' }, 'fallback')).toBe('code')
    expect(failureText(new Error('thrown'), 'fallback')).toBe('thrown')
    expect(failureText('direct', 'fallback')).toBe('direct')
    expect(failureText({}, 'fallback')).toBe('fallback')
  })
})
