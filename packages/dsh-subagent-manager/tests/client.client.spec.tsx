import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, create } from 'react-test-renderer'
import type { ReactTestRenderer } from 'react-test-renderer'
import { apply } from '../src/client/index.tsx'
import { NewSubagentDialog, SubagentComposerButton, SubagentRowBadge, SubagentStartAction, SubagentRowDetails } from '../src/client/components.tsx'
import { en, format, zh } from '../src/client/locales.ts'
import { SubagentClientStore, SubagentDialogController } from '../src/client/store.ts'
import type { SubagentClientSnapshot } from '../src/client/store.ts'
import type { SubagentApiResult, SubagentRow, SubagentSnapshot, SubagentStartForSessionRequest } from '../src/types.ts'

const t = (key: string, values: Record<string, string | number> = {}): string => format(en[key] ?? key, values)

beforeAll(() => {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  if (globalThis.window === undefined) {
    ;(globalThis as any).window = {
      addEventListener() {},
      removeEventListener() {},
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    }
  }
  if (globalThis.document === undefined) {
    ;(globalThis as any).document = {
      visibilityState: 'visible',
      activeElement: null,
      addEventListener() {},
      removeEventListener() {},
    }
  }
})

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function subagent(overrides: Partial<SubagentRow> = {}): SubagentRow {
  const now = 1_700_000_000_000
  return {
    id: 'subagent-1',
    coordinatorSessionId: 'session-a',
    childSessionId: 'session-child-1',
    name: 'subagent-fix',
    title: 'Fix parser',
    task: 'Fix the parser and run tests.',
    worktreePath: '/wt/fix',
    taskId: 'task-3',
    provider: 'spawn',
    status: 'running',
    taskStatus: 'in_progress',
    state: 'running',
    active: true,
    createdAt: now,
    startedAt: now + 1_000,
    ...overrides,
  }
}

function snapshot(subagents: SubagentRow[], worktrees: SubagentSnapshot['worktrees'] = []): SubagentSnapshot {
  return {
    subagents,
    worktrees,
    worktreeManagerAvailable: true,
    generatedAt: 1_700_000_000_000,
  }
}

function fakeApi(initial: SubagentSnapshot) {
  let current = initial
  const list = vi.fn(async (): Promise<SubagentApiResult<SubagentSnapshot>> => ({ ok: true, value: current }))
  const start = vi.fn(async (request: SubagentStartForSessionRequest): Promise<SubagentApiResult<SubagentRow>> => {
    const created = subagent({
      id: 'subagent-new',
      name: 'subagent-new',
      coordinatorSessionId: request.coordinatorSessionId,
      worktreePath: request.worktree ?? null,
      task: request.task,
      active: false,
      state: 'done',
      status: 'done',
      taskStatus: 'completed',
    })
    current = { ...current, subagents: [...current.subagents, created], generatedAt: current.generatedAt + 1 }
    return { ok: true, value: created }
  })
  const stop = vi.fn(async (id: string): Promise<SubagentApiResult<SubagentRow>> => {
    const target = current.subagents.find(candidate => candidate.id === id)
    if (target === undefined) return { ok: false, error: { code: 'subagent-manager/not-found', message: 'missing' } }
    const stopped = { ...target, status: 'canceled' as const, state: 'canceled' as const, taskStatus: 'canceled' as const, active: false }
    current = { ...current, subagents: current.subagents.map(candidate => candidate.id === id ? stopped : candidate), generatedAt: current.generatedAt + 1 }
    return { ok: true, value: stopped }
  })
  const retry = vi.fn(async (id: string): Promise<SubagentApiResult<SubagentRow>> => {
    const target = current.subagents.find(candidate => candidate.id === id)
    if (target === undefined) return { ok: false, error: { code: 'subagent-manager/not-found', message: 'missing' } }
    const created = subagent({ ...target, id: 'subagent-retried', retryOf: id, attempt: 2 })
    current = { ...current, subagents: [...current.subagents, created], generatedAt: current.generatedAt + 1 }
    return { ok: true, value: created }
  })
  const archive = vi.fn(async (id: string): Promise<SubagentApiResult<SubagentRow>> => {
    const target = current.subagents.find(candidate => candidate.id === id)
    if (target === undefined) return { ok: false, error: { code: 'subagent-manager/not-found', message: 'missing' } }
    current = { ...current, subagents: current.subagents.filter(candidate => candidate.id !== id), generatedAt: current.generatedAt + 1 }
    return { ok: true, value: { ...target, archivedAt: 1 } }
  })
  return { list, start, stop, retry, archive, set(next: SubagentSnapshot) { current = next } }
}

function fakeDialogStore(initial: SubagentClientSnapshot) {
  let current = initial
  const listeners = new Set<() => void>()
  const start = vi.fn(async (request: SubagentStartForSessionRequest): Promise<SubagentApiResult<SubagentRow>> => {
    const created = subagent({
      id: 'subagent-started',
      coordinatorSessionId: request.coordinatorSessionId,
      worktreePath: request.worktree ?? null,
      task: request.task,
      state: 'running',
      status: 'running',
    })
    current = { ...current, subagents: [...current.subagents, created] }
    for (const listener of [...listeners]) listener()
    return { ok: true, value: created }
  })
  const notify = (): void => { for (const listener of [...listeners]) listener() }
  const stopSubagent = vi.fn(async (id: string): Promise<SubagentApiResult<SubagentRow>> => {
    const target = current.subagents.find(candidate => candidate.id === id)
    if (target === undefined) return { ok: false, error: { code: 'subagent-manager/not-found', message: 'missing' } }
    const stopped: SubagentRow = { ...target, status: 'canceled', state: 'canceled', taskStatus: 'canceled', active: false }
    current = { ...current, subagents: current.subagents.map(candidate => candidate.id === id ? stopped : candidate) }
    notify()
    return { ok: true, value: stopped }
  })
  const retrySubagent = vi.fn(async (id: string): Promise<SubagentApiResult<SubagentRow>> => {
    const target = current.subagents.find(candidate => candidate.id === id)
    if (target === undefined) return { ok: false, error: { code: 'subagent-manager/not-found', message: 'missing' } }
    const created = subagent({ ...target, id: 'subagent-retried', retryOf: id, attempt: 2, state: 'running', status: 'running', taskStatus: 'in_progress', active: true })
    current = { ...current, subagents: [...current.subagents, created] }
    notify()
    return { ok: true, value: created }
  })
  const archiveSubagent = vi.fn(async (id: string): Promise<SubagentApiResult<SubagentRow>> => {
    const target = current.subagents.find(candidate => candidate.id === id)
    if (target === undefined) return { ok: false, error: { code: 'subagent-manager/not-found', message: 'missing' } }
    current = { ...current, subagents: current.subagents.filter(candidate => candidate.id !== id) }
    notify()
    return { ok: true, value: { ...target, archivedAt: 1 } }
  })
  return {
    start,
    startSubagent: start,
    stopSubagent,
    retrySubagent,
    archiveSubagent,
    async refresh() {},
    getSnapshot: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(next: SubagentClientSnapshot) {
      current = next
      notify()
    },
  }
}

describe('Subagent client store and activity', () => {
  it('loads snapshots, deduplicates refreshes and starts Subagents through the API', async () => {
    const api = fakeApi(snapshot([subagent()]))
    const store = new SubagentClientStore(api as any, 60_000)
    try {
      await store.refresh()
      expect(store.getSnapshot().subagents).toHaveLength(1)
      expect(store.getSnapshot().loaded).toBe(true)
      expect(api.list).toHaveBeenCalledTimes(1)
      await store.refresh()
      expect(api.list).toHaveBeenCalledTimes(2)
      const started = await store.startSubagent({
        coordinatorSessionId: 'session-a',
        task: 'Another task',
        worktree: '/wt/fix',
      })
      expect(started.ok).toBe(true)
      expect(store.getSnapshot().subagents).toHaveLength(2)
      expect(api.start).toHaveBeenCalledWith({
        coordinatorSessionId: 'session-a',
        task: 'Another task',
        worktree: '/wt/fix',
      })
      await store.refresh()
      expect(store.getSnapshot().error).toBeNull()
    } finally {
      store.dispose()
    }
  })

  it('delegates stop, retry and archive through the API and refreshes the snapshot', async () => {
    const api = fakeApi(snapshot([subagent()]))
    const store = new SubagentClientStore(api as any, 60_000)
    try {
      await store.refresh()
      const stopped = await store.stopSubagent('subagent-1')
      expect(stopped.ok).toBe(true)
      expect(api.stop).toHaveBeenCalledWith('subagent-1')
      expect(store.getSnapshot().subagents[0]).toMatchObject({ status: 'canceled', taskStatus: 'canceled', active: false })

      const retried = await store.retrySubagent('subagent-1')
      expect(retried.ok).toBe(true)
      expect(api.retry).toHaveBeenCalledWith('subagent-1', undefined)
      expect(store.getSnapshot().subagents.some(candidate => candidate.retryOf === 'subagent-1')).toBe(true)

      const archived = await store.archiveSubagent('subagent-1')
      expect(archived.ok).toBe(true)
      expect(api.archive).toHaveBeenCalledWith('subagent-1')
      expect(store.getSnapshot().subagents.some(candidate => candidate.id === 'subagent-1')).toBe(false)
    } finally {
      store.dispose()
    }
  })

  it('keeps a refresh error visible and refreshes again on focus subscribers', async () => {
    const api = {
      list: vi.fn(async (): Promise<SubagentApiResult<SubagentSnapshot>> => ({
        ok: false,
        error: { code: 'network', message: 'offline' },
      })),
      start: vi.fn(),
    }
    const store = new SubagentClientStore(api as any, 60_000)
    try {
      await store.refresh()
      expect(store.getSnapshot()).toMatchObject({ loaded: true, error: 'offline' })
      const listener = vi.fn()
      const off = store.subscribe(listener)
      await flush()
      expect(api.list.mock.calls.length).toBeGreaterThanOrEqual(2)
      off()
    } finally {
      store.dispose()
    }
  })

  it('adds SubagentRecord facts only to native Subagent rows for Subagent child Sessions', async () => {
    const store = fakeDialogStore({
      subagents: [subagent({ state: 'attention', status: 'running', active: true })],
      worktrees: [],
      worktreeManagerAvailable: true,
      generatedAt: 1,
      loaded: true,
      error: null,
    })
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(<SubagentRowDetails store={store as any} t={t} itemId="session-child-1" />)
    })
    await flush()
    const text = JSON.stringify(renderer.toJSON())
    expect(text).toContain('Subagent · Needs you')
    expect(text).toContain('Worktree: /wt/fix')
    expect(text).toContain('Task: Fix parser')
    expect(text).toContain('Shared task: task-3')
    expect(text).toContain('Dispatch: subagent-1')
    expect(text).toContain('Task status: In progress')
    expect(text).toContain('Stop')
    await act(async () => { renderer.unmount() })

    await act(async () => {
      renderer = create(<SubagentRowDetails store={store as any} t={t} itemId="session-ordinary-subagent" />)
    })
    expect(renderer.toJSON()).toBeNull()
    await act(async () => { renderer.unmount() })
  })

  it('offers Stop, Retry and Archive on Subagent hover details and refreshes after each action', async () => {
    const store = fakeDialogStore({
      subagents: [subagent({ state: 'attention', status: 'running', active: true })],
      worktrees: [],
      worktreeManagerAvailable: true,
      generatedAt: 1,
      loaded: true,
      error: null,
    })
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(<SubagentRowDetails store={store as any} t={t} itemId="session-child-1" />)
    })
    await flush()
    const button = (label: string) => renderer.root.findAllByType('button').find(candidate => candidate.props.children === label)

    const stopButton = button('Stop')
    expect(stopButton).toBeDefined()
    expect(button('Retry')).toBeUndefined()
    expect(button('Archive')).toBeUndefined()
    await act(async () => {
      stopButton!.props.onClick({ stopPropagation() {} })
      await Promise.resolve()
    })
    await flush()
    expect(store.stopSubagent).toHaveBeenCalledWith('subagent-1')
    expect(store.getSnapshot().subagents[0]).toMatchObject({ status: 'canceled', state: 'canceled', taskStatus: 'canceled', active: false })

    const retryButton = button('Retry')
    const archiveButton = button('Archive')
    expect(retryButton).toBeDefined()
    expect(archiveButton).toBeDefined()
    await act(async () => {
      retryButton!.props.onClick({ stopPropagation() {} })
      await Promise.resolve()
    })
    await flush()
    expect(store.retrySubagent).toHaveBeenCalledWith('subagent-1')
    expect(store.getSnapshot().subagents.some(candidate => candidate.retryOf === 'subagent-1')).toBe(true)

    await act(async () => {
      button('Archive')!.props.onClick({ stopPropagation() {} })
      await Promise.resolve()
    })
    await flush()
    expect(store.archiveSubagent).toHaveBeenCalledWith('subagent-1')
    expect(store.getSnapshot().subagents.some(candidate => candidate.id === 'subagent-1')).toBe(false)
    await act(async () => { renderer.unmount() })
  })

  it('keeps Chinese and English copy keys aligned', () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort())
  })
})

describe('Subagent client surfaces', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the active Subagent count only for the matching coordinator Session', async () => {
    const api = fakeApi(snapshot([
      subagent(),
      subagent({ id: 'subagent-2', state: 'attention', active: true }),
      subagent({ id: 'subagent-3', state: 'done', status: 'done', active: false }),
      subagent({ id: 'subagent-other', coordinatorSessionId: 'session-b', state: 'running', active: true }),
    ]))
    const store = new SubagentClientStore(api as any, 60_000)
    try {
      await store.refresh()
      let renderer!: ReactTestRenderer
      await act(async () => {
        renderer = create(<SubagentRowBadge store={store} t={t} sessionId="session-a" />)
      })
      await flush()
      expect(JSON.stringify(renderer.toJSON())).toContain('2')
      expect(JSON.stringify(renderer.toJSON())).not.toContain('session-b')
      await act(async () => { renderer.unmount() })
    } finally {
      store.dispose()
    }
  })

  it('opens the shared dialog from a Session row and from the composer, passing Session identity', async () => {
    const dialogs = new SubagentDialogController()
    const stopPropagation = vi.fn()
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <>
          <SubagentStartAction dialogs={dialogs} t={t} sessionId="session-a" displayTitle="Dialogue timing"/>
          <SubagentComposerButton dialogs={dialogs} t={t} sessionId="session-a"/>
        </>,
      )
    })
    const buttons = renderer.root.findAllByType('button')
    expect(buttons).toHaveLength(2)
    await act(async () => {
      buttons[0]!.props.onClick({ preventDefault() {}, stopPropagation })
    })
    expect(dialogs.getSnapshot()).toEqual({ coordinatorSessionId: 'session-a', coordinatorTitle: 'Dialogue timing' })
    expect(stopPropagation).toHaveBeenCalled()
    await act(async () => {
      buttons[1]!.props.onClick({ preventDefault() {}, stopPropagation })
    })
    expect(dialogs.getSnapshot()).toEqual({ coordinatorSessionId: 'session-a' })
    await act(async () => { renderer.unmount() })
  })

  it('submits a New Subagent dialog with the selected idle worktree and closes after success', async () => {
    const store = fakeDialogStore({
      subagents: [],
      worktrees: [{
        path: '/wt/fix-timing',
        branch: 'fix-timing',
        repositoryName: 'repo',
        dirtyFiles: 0,
        ahead: 2,
        behind: 1,
      }],
      worktreeManagerAvailable: true,
      generatedAt: 1,
      loaded: true,
      error: null,
    })
    const closed = vi.fn()
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <NewSubagentDialog
          store={store as any}
          dialog={{ coordinatorSessionId: 'session-a', coordinatorTitle: 'Dialogue timing' }}
          t={t}
          onClose={closed}
        />,
      )
      await Promise.resolve()
    })
    await flush()
    const textarea = renderer.root.findByType('textarea')
    const form = renderer.root.findByType('form')
    expect(JSON.stringify(renderer.toJSON())).toContain('Dialogue timing')
    expect(JSON.stringify(renderer.toJSON())).toContain('fix-timing')
    const startButton = renderer.root.findAllByType('button').find(button =>
      button.props.type === 'submit')
    expect(startButton?.props.disabled).toBe(true)
    await act(async () => {
      textarea.props.onChange({ target: { value: 'Fix the dialogue timing window' } })
    })
    await act(async () => {
      form.props.onSubmit({ preventDefault() {} })
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(store.start).toHaveBeenCalledWith({
      coordinatorSessionId: 'session-a',
      task: 'Fix the dialogue timing window',
      worktree: '/wt/fix-timing',
      trackTask: true,
    })
    expect(closed).toHaveBeenCalledTimes(1)
    await act(async () => { renderer.unmount() })
  })

  it('explains an unavailable or empty worktree list and keeps starting disabled', async () => {
    const store = fakeDialogStore({
      subagents: [],
      worktrees: [],
      worktreeManagerAvailable: false,
      generatedAt: 1,
      loaded: true,
      error: null,
    })
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <NewSubagentDialog
          store={store as any}
          dialog={{ coordinatorSessionId: 'session-a' }}
          t={t}
          onClose={() => {}}
        />,
      )
      await Promise.resolve()
    })
    await flush()
    const text = JSON.stringify(renderer.toJSON())
    expect(text).toContain('dsh-worktree-manager is not loaded')
    expect(renderer.root.findByType('select').props.disabled).toBe(true)
    await act(async () => { renderer.unmount() })
  })

  it('shows a start failure in the dialog instead of closing it', async () => {
    const store = fakeDialogStore({
      subagents: [],
      worktrees: [{
        path: '/wt/fix-timing',
        branch: 'fix-timing',
        repositoryName: 'repo',
        dirtyFiles: 0,
        ahead: 2,
        behind: 1,
      }],
      worktreeManagerAvailable: true,
      generatedAt: 1,
      loaded: true,
      error: null,
    })
    store.start.mockResolvedValueOnce({ ok: false, error: { code: 'subagent-manager/start-failed', message: 'quota reached' } })
    const closed = vi.fn()
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <NewSubagentDialog
          store={store as any}
          dialog={{ coordinatorSessionId: 'session-a' }}
          t={t}
          onClose={closed}
        />,
      )
      await Promise.resolve()
    })
    await flush()
    await act(async () => {
      renderer.root.findByType('textarea').props.onChange({ target: { value: 'Do it' } })
    })
    await act(async () => {
      renderer.root.findByType('form').props.onSubmit({ preventDefault() {} })
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(closed).not.toHaveBeenCalled()
    expect(JSON.stringify(renderer.toJSON())).toContain('quota reached')
    await act(async () => { renderer.unmount() })
  })
})

describe('Subagent client compat entry', () => {
  function fakeClientContext(options: { missing?: readonly string[] } = {}) {
    const registrations: string[] = []
    const missing = new Set(options.missing ?? [])
    const services: Record<string, unknown> = {}
    const slots = {
      inject: (_slot: string, register: () => (() => void) | Iterable<() => void>) => {
        const result = register()
        return typeof result === 'function' ? result : () => {}
      },
      register: (entry: Record<string, unknown>) => {
        registrations.push(String(entry.name))
        return () => {}
      },
    }
    const locale = {
      register: () => () => {},
      bind: () => (key: string) => en[key] ?? key,
    }
    if (!missing.has('slots')) services.slots = slots
    if (!missing.has('locale')) services.locale = locale
    const ctx = {
      slots,
      locale,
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
    return { ctx, registrations }
  }

  it('registers only additive slots and no duplicate subagent list when required services exist', () => {
    const { ctx, registrations } = fakeClientContext()
    const dispose = apply(ctx as any)
    expect([...registrations].sort()).toEqual([
      'conversation.input.left',
      'conversation.session.panel.activity.item.details',
      'shell.overlay',
      'sidebar.session.row.trailing',
      'sidebar.workspaces.session.row.action',
    ])
    expect(registrations).not.toContain('sessionPanelActivities')
    expect(typeof dispose).toBe('function')
    dispose()
  })

  it('skips the UI cleanly when a required locale service is missing', () => {
    const { ctx, registrations } = fakeClientContext({ missing: ['locale'] })
    expect(() => apply(ctx as any)).not.toThrow()
    expect(registrations).toEqual([])
  })
})
