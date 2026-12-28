import { describe, expect, it, vi } from 'vitest'
import { apply } from '../src/client/index.tsx'

function fakeClientContext(options: { missing?: readonly string[], withWorkspace?: boolean } = {}) {
  const services: Record<string, unknown> = {}
  const registrations: string[] = []
  const missing = new Set(options.missing ?? [])
  const slots = {
    inject: (_slot: string, register: () => (() => void) | Iterable<() => void>) => {
      const result = register()
      return typeof result === 'function' ? result : () => {}
    },
    register: (options: Record<string, unknown>) => {
      registrations.push(String(options.name))
      return () => {}
    },
  }
  const locale = {
    register: () => () => {},
    bind: () => (key: string) => key,
  }
  const layout = { selectPanel: vi.fn(), beginNavigation: vi.fn() }
  if (!missing.has('slots')) services.slots = slots
  if (!missing.has('locale')) services.locale = locale
  if (!missing.has('layout')) services.layout = layout
  if (options.withWorkspace === true) {
    services.uiWorkspace = { openSession: vi.fn(), startSession: vi.fn() }
  }
  const ctx = {
    slots,
    locale,
    layout,
    get: (name: string) => services[name],
    effect: (register: () => (() => void) | void) => {
      const dispose = register()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    inject: (deps: readonly string[], callback: (child: unknown) => unknown) => {
      if (deps.some(dep => services[dep] === undefined)) return undefined
      return callback(ctx)
    },
  }
  return { ctx, registrations, layout, services }
}

describe('worktree manager compat entry', () => {
  it('mounts the UI when required services exist, even without uiWorkspace', () => {
    const { ctx, registrations } = fakeClientContext()
    const dispose = apply(ctx as any)
    expect([...registrations].sort()).toEqual([
      'conversation.session.panel.environment.row',
      'main',
      'sidebar.panellist',
    ])
    expect(typeof dispose).toBe('function')
    dispose()
  })

  it('skips the UI cleanly when a required service is missing', () => {
    const { ctx, registrations } = fakeClientContext({ missing: ['layout'] })
    expect(() => apply(ctx as any)).not.toThrow()
    expect(registrations).toEqual([])
  })
})
