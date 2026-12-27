/** The minimal overlay offers install/update actions and handles dismissal and failures. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer'
import type { HubContextLike } from '../src/client/hub.ts'
import { EnhancementsHub } from '../src/client/EnhancementsHub.tsx'
import { dictionaries } from '../src/client/locales.ts'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function text(node: ReactTestInstance | string): string {
  if (typeof node === 'string') return node
  return node.children.map(child => text(child)).join('')
}

function translate(key: string): string {
  return dictionaries.zh[key] ?? key
}

function context(remote: unknown, version: string | undefined = '0.3.0-rc.2'): HubContextLike {
  return {
    get: (name: string) => {
      if (name === 'remote:pluginManager') return remote
      if (name === 'modules' && version !== undefined) return { manifest: { release: { version } } }
      return undefined
    },
  }
}

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
    removeItem: key => { values.delete(key) },
    clear: () => { values.clear() },
    key: index => [...values.keys()][index] ?? null,
    get length() { return values.size },
  }
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

async function mount(ctx: HubContextLike): Promise<ReactTestRenderer> {
  let root: ReactTestRenderer | undefined
  await act(async () => { root = create(<EnhancementsHub ctx={ctx} t={translate} />) })
  await flush()
  return root as ReactTestRenderer
}

function stubRegistry(version: string | (() => string)): void {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({
      'dist-tags': {
        'dsh-0.3': typeof version === 'function' ? version() : version,
        'dsh-0.4': typeof version === 'function' ? version() : version,
      },
    }),
  })))
}

const PACKAGE = '@monozx/dsh-sidechat-enhancements'
const INSTALLED = { name: PACKAGE, installed: true, availability: 'profile', update: 'registry', version: '0.3.4' }

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('EnhancementsHub', () => {
  it('offers install for a missing whitelisted plugin and uses the line dist-tag', async () => {
    stubRegistry('0.3.4')
    const listBundles = vi.fn()
      .mockResolvedValueOnce({ ok: true, value: [] })
      .mockResolvedValueOnce({ ok: true, value: [INSTALLED] })
    const installBundle = vi.fn(async () => ({ ok: true, value: { application: 'applied' } }))
    const listVersions = vi.fn(async () => ({ ok: true, value: { status: 'listed', versions: [] } }))
    const inspect = vi.fn(async () => ({ ok: true, value: { status: 'accepted', version: '0.3.4' } }))
    const root = await mount(context({ listBundles, installBundle, listVersions, inspect, updateBundle: vi.fn() }))

    let body = text(root.root)
    expect(body).toContain('DSH 增强插件更新器')
    expect(body).toContain('侧聊增强')
    expect(body).toContain('1 个尚未安装')
    const install = root.root.findAllByType('button').find(button => text(button) === '安装')
    expect(install).toBeDefined()
    await act(async () => { await install?.props.onClick() })
    await flush()
    expect(inspect).toHaveBeenCalledExactlyOnceWith(`${PACKAGE}@dsh-0.3`, {})
    expect(installBundle).toHaveBeenCalledExactlyOnceWith(`${PACKAGE}@0.3.4`, {})
    body = text(root.root)
    expect(body).toContain('已完成。')
    expect(body).not.toContain('1 个尚未安装')
    await act(async () => { root.unmount() })
  })

  it('shows a newer compatible release and updates through DSH with its registry', async () => {
    stubRegistry('0.3.5')
    const listBundles = vi.fn(async () => ({ ok: true, value: [INSTALLED] }))
    const listVersions = vi.fn(async () => ({
      ok: true,
      value: {
        status: 'listed',
        registry: 'https://registry.npmjs.org/',
        versions: [
          // Published 0.4.0 predates generated engines.dsh, so DSH's list
          // alone would treat it as compatible on a 0.3 runtime.
          { version: '0.4.0', bundle: true },
          { version: '0.3.5', bundle: true },
        ],
      },
    }))
    const updateBundle = vi.fn(async () => ({
      ok: true,
      value: { step: 'install', result: { application: 'restart-required' } },
    }))
    const root = await mount(context({ listBundles, listVersions, updateBundle }))

    expect(text(root.root)).toContain('1 个可更新')
    const update = root.root.findAllByType('button').find(button => text(button) === '更新到 0.3.5')
    expect(update).toBeDefined()
    await act(async () => { await update?.props.onClick() })
    await flush()
    expect(updateBundle).toHaveBeenCalledExactlyOnceWith(PACKAGE, '0.3.5', { registry: 'https://registry.npmjs.org/' })
    expect(text(root.root)).toContain('已完成，重启 DSH 后生效。')
    expect(root.root.findAllByType('button').some(button => text(button) === '更新到 0.3.5')).toBe(false)
    await act(async () => { root.unmount() })
  })

  it('does not offer an update when the DSH-line tag still names the installed version', async () => {
    stubRegistry('0.3.4')
    const manager = {
      listBundles: vi.fn(async () => ({ ok: true, value: [INSTALLED] })),
      listVersions: vi.fn(async () => ({
        ok: true,
        value: { status: 'listed', registry: 'https://registry.npmjs.org/', versions: [{ version: '0.4.0', bundle: true }] },
      })),
      updateBundle: vi.fn(),
    }
    const root = await mount(context(manager))
    expect(root.toJSON()).toBeNull()
    expect(manager.updateBundle).not.toHaveBeenCalled()
    await act(async () => { root.unmount() })
  })

  it('offers a DSH generic update for a non-whitelisted installed plugin', async () => {
    stubRegistry('0.3.4')
    const other = {
      name: '@acme/editor-plugin',
      installed: true,
      availability: 'profile',
      update: 'registry',
      version: '1.0.0',
    }
    const listVersions = vi.fn(async () => ({
      ok: true,
      value: {
        status: 'listed',
        registry: 'https://registry.npmjs.org/',
        versions: [{ version: '1.1.0', bundle: true }],
      },
    }))
    const updateBundle = vi.fn(async () => ({
      ok: true,
      value: { step: 'install', result: { application: 'restart-required' } },
    }))
    const root = await mount(context({
      listBundles: vi.fn(async () => ({ ok: true, value: [other] })),
      listVersions,
      updateBundle,
    }))
    let body = text(root.root)
    expect(body).toContain('@acme/editor-plugin')
    expect(body).toContain('1 个可更新')
    expect(body).toContain('更新到 1.1.0')
    const update = root.root.findAllByType('button').find(button => text(button) === '更新到 1.1.0')
    await act(async () => { await update?.props.onClick() })
    await flush()
    expect(updateBundle).toHaveBeenCalledExactlyOnceWith(
      '@acme/editor-plugin',
      '1.1.0',
      { registry: 'https://registry.npmjs.org/' },
    )
    body = text(root.root)
    expect(body).toContain('已完成，重启 DSH 后生效。')
    await act(async () => { root.unmount() })
  })

  it('shows an install failure and keeps the install action for retry', async () => {
    stubRegistry('0.3.4')
    const listBundles = vi.fn(async () => ({ ok: true, value: [] }))
    const inspect = vi.fn(async () => ({ ok: true, value: { status: 'accepted', version: '0.3.4' } }))
    const installBundle = vi.fn(async () => ({
      ok: true,
      value: { application: 'failed', error: { diagnostic: 'registry rejected' } },
    }))
    const root = await mount(context({
      listBundles,
      inspect,
      installBundle,
      listVersions: vi.fn(),
      updateBundle: vi.fn(),
    }))
    const install = root.root.findAllByType('button').find(button => text(button) === '安装')
    await act(async () => { await install?.props.onClick() })
    await flush()
    expect(installBundle).toHaveBeenCalledExactlyOnceWith(`${PACKAGE}@0.3.4`, {})
    expect(text(root.root)).toContain('操作失败：registry rejected')
    expect(root.root.findAllByType('button').some(button => text(button) === '安装')).toBe(true)
    await act(async () => { root.unmount() })
  })

  it('shows a readable action failure without discarding the available action', async () => {
    stubRegistry('0.3.5')
    const manager = {
      listBundles: vi.fn(async () => ({ ok: true, value: [INSTALLED] })),
      listVersions: vi.fn(async () => ({
        ok: true,
        value: { status: 'listed', versions: [{ version: '0.3.5', bundle: true }] },
      })),
      updateBundle: vi.fn(async () => ({
        ok: true,
        value: { step: 'install', result: { application: 'failed', error: { diagnostic: 'registry rejected' } } },
      })),
    }
    const root = await mount(context(manager))
    const update = root.root.findAllByType('button').find(button => text(button) === '更新到 0.3.5')
    await act(async () => { await update?.props.onClick() })
    await flush()
    expect(text(root.root)).toContain('操作失败：registry rejected')
    expect(root.root.findAllByType('button').some(button => text(button) === '更新到 0.3.5')).toBe(true)
    await act(async () => { root.unmount() })
  })

  it('dismisses the current actionable set and shows a changed set again', async () => {
    let version = '0.3.5'
    stubRegistry(() => version)
    const manager = {
      listBundles: vi.fn(async () => ({ ok: true, value: [INSTALLED] })),
      listVersions: vi.fn(async () => ({
        ok: true,
        value: { status: 'listed', versions: [{ version, bundle: true }] },
      })),
      updateBundle: vi.fn(),
    }
    const ctx = context(manager)
    let root = await mount(ctx)
    const dismiss = root.root.findAllByType('button').find(button => text(button) === '关闭')
    await act(async () => { dismiss?.props.onClick() })
    expect(root.toJSON()).toBeNull()
    await act(async () => { root.unmount() })

    root = await mount(ctx)
    expect(root.toJSON()).toBeNull()
    await act(async () => { root.unmount() })

    version = '0.3.6'
    root = await mount(ctx)
    expect(text(root.root)).toContain('更新到 0.3.6')
    await act(async () => { root.unmount() })
  })

  it('renders nothing when no whitelisted action exists or the remote is unavailable', async () => {
    stubRegistry('0.3.4')
    const quiet = await mount(context({
      listBundles: async () => ({ ok: true, value: [INSTALLED] }),
      listVersions: async () => ({ ok: true, value: { status: 'listed', versions: [] } }),
      updateBundle: vi.fn(),
    }))
    expect(quiet.toJSON()).toBeNull()
    await act(async () => { quiet.unmount() })

    const unavailable = await mount(context(undefined))
    expect(unavailable.toJSON()).toBeNull()
    await act(async () => { unavailable.unmount() })
  })
})
