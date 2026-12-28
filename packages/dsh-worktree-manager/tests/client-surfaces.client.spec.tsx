import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, create } from 'react-test-renderer'
import type { ReactTestRenderer } from 'react-test-renderer'
import { WorktreeEnvironmentRow } from '../src/client/EnvironmentRow.tsx'
import { en, format } from '../src/client/locales.ts'
import { WorktreePanel } from '../src/client/Panel.tsx'
import type { SessionWorktreeMatch, WorktreeListSnapshot, WorktreeRow } from '../src/types.ts'

const t = (key: string, values: Record<string, string | number> = {}): string => format(en[key] ?? key, values)

function row(path: string, patch: Partial<WorktreeRow> = {}): WorktreeRow {
  return {
    path,
    repositoryRoot: '/repo',
    repositoryName: 'repo',
    branch: 'feat-demo',
    missing: false,
    locked: false,
    dirty: { files: 0, insertions: 0, deletions: 0, untracked: 0 },
    error: null,
    lastCommitAt: Date.now(),
    baseBranch: 'main',
    ahead: 1,
    behind: 0,
    merged: false,
    holders: [],
    sessions: [],
    reservation: null,
    meta: { note: '', updatedAt: 0 },
    ...patch,
  }
}

function snapshot(worktrees: WorktreeRow[]): WorktreeListSnapshot {
  return {
    workspaceId: null,
    workspaceTitle: 'All workspaces',
    workspaces: [{ id: 'ws-1', title: 'Test workspace' }],
    repos: [{ root: '/repo', name: 'repo' }],
    worktrees,
    failedRepos: [],
    generatedAt: Date.now(),
  }
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function labelOf(instance: any): string {
  if (typeof instance === 'string') return instance
  if (!Array.isArray(instance?.children)) return ''
  return instance.children.map((child: any) => labelOf(child)).join('')
}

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
  if (globalThis.HTMLElement === undefined) {
    ;(globalThis as any).HTMLElement = class {}
  }
})

afterAll(() => {
  // Keep node globals for any other spec in this file; no production code reads them after unmount.
})

describe('worktree manager client surfaces', () => {
  it('opens and deletes a row returned by a legacy Host without a reservation field', async () => {
    const legacy = row('/repo/.agents/worktrees/feat-legacy', { branch: 'feat-legacy' })
    delete (legacy as unknown as { reservation?: unknown }).reservation
    const api = {
      list: vi.fn().mockResolvedValue({ ok: true, value: snapshot([legacy]) }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    let rootText = JSON.stringify(renderer.toJSON())
    expect(rootText).toContain('Idle')
    expect(rootText).not.toContain('Reserved')
    await act(async () => {
      renderer.root.findByProps({ 'data-worktree-path': legacy.path })
        .findByProps({ className: 'wtm-row-head' }).props.onClick()
    })
    rootText = JSON.stringify(renderer.toJSON())
    expect(rootText).toContain('No live session holds this worktree')
    const deleteButton = renderer.root.findByProps({ 'data-worktree-path': legacy.path })
      .findAllByType('button').find(candidate => labelOf(candidate).includes('Delete worktree'))
    expect(deleteButton).toBeDefined()
    await act(async () => { renderer.unmount() })
  })

  it('renders the panel rows from the authenticated API and keeps dirty changes visible', async () => {
    const worktrees = [
      row('/repo/.agents/worktrees/feat-clean', { branch: 'feat-clean' }),
      row('/repo/.agents/worktrees/feat-dirty', {
        branch: 'feat-dirty',
        dirty: { files: 2, insertions: 5, deletions: 1, untracked: 1 },
        holders: [{ sessionId: 'session-1', title: 'Worktree lab' }],
      }),
    ]
    const api = {
      list: vi.fn().mockResolvedValue({ ok: true, value: snapshot(worktrees) }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    const text = JSON.stringify(renderer.toJSON())
    expect(text).toContain('feat-clean')
    expect(text).toContain('feat-dirty')
    expect(text).toContain('2 worktrees · 1 in use · 1 changed')
    expect(text).toContain('+5 −1 · 1 untracked')
    expect(text).toContain('In use')
    expect(renderer.root.findByProps({ 'data-worktree-path': worktrees[1]!.path })
      .findByProps({ className: 'wtm-usage is-active' }).children.length).toBeGreaterThan(0)
    expect(api.list).toHaveBeenCalledWith({}, expect.any(AbortSignal))
    const select = renderer.root.findByProps({ 'aria-label': 'Workspace' })
    expect(select.props.value).toBe('all')
    expect(labelOf(select)).toContain('All workspaces')
    expect(renderer.root.findAllByProps({ className: 'wtm-select-caret' }).length).toBeGreaterThan(0)
    await act(async () => { renderer.unmount() })
  })

  it('highlights in-use rows and opens the holder Session separately from linked Sessions', async () => {
    const active = row('/repo/.agents/worktrees/feat-active', {
      branch: 'feat-active',
      holders: [
        { sessionId: 'session-holder-1', title: 'Worktree lab' },
        { sessionId: 'session-holder-2', title: 'Second worker' },
      ],
      sessions: [
        { sessionId: 'session-holder-1', title: 'Worktree lab', live: true },
        { sessionId: 'session-holder-2', title: 'Second worker', live: true },
        { sessionId: 'session-old', title: 'Older session', live: false },
      ],
    })
    const idle = row('/repo/.agents/worktrees/feat-idle', { branch: 'feat-idle' })
    const api = {
      list: vi.fn().mockResolvedValue({ ok: true, value: snapshot([active, idle]) }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    const openSession = vi.fn()
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={openSession} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()

    const activeRow = renderer.root.findByProps({ 'data-worktree-path': active.path })
    expect(activeRow.props.className).toBe('wtm-row is-in-use')
    expect(renderer.root.findByProps({ 'data-worktree-path': idle.path }).props.className).toBe('wtm-row')
    const holderChip = activeRow.findByProps({ className: 'wtm-holder-chip' })
    expect(labelOf(holderChip)).toContain('Using')
    expect(labelOf(holderChip)).toContain('Worktree lab')
    expect(labelOf(holderChip)).toContain('+1')
    expect(holderChip.props.title).toContain('Worktree lab · Second worker')
    const collapsedText = labelOf(activeRow)
    expect(collapsedText).toContain('Older session')
    expect(collapsedText.match(/Worktree lab/gu)).toHaveLength(1)

    const stopPropagation = vi.fn()
    act(() => { holderChip.props.onClick({ stopPropagation }) })
    expect(stopPropagation).toHaveBeenCalledOnce()
    expect(openSession).toHaveBeenLastCalledWith('session-holder-1')

    act(() => { activeRow.findByProps({ className: 'wtm-row-head' }).props.onClick() })
    const labels = renderer.root.findAllByProps({ className: 'wtm-label' }).map(labelOf)
    expect(labels).toContain('In use by')
    expect(labels).toContain('Other sessions')
    expect(labels).not.toContain('Sessions')
    const holderButtons = renderer.root.findAll(node =>
      node.type === 'button' && node.props.className === 'wtm-link wtm-holder-session')
    expect(holderButtons.map(labelOf)).toEqual(['Worktree lab', 'Second worker'])
    act(() => { holderButtons[1]!.props.onClick() })
    expect(openSession).toHaveBeenLastCalledWith('session-holder-2')
    await act(async () => { renderer.unmount() })
  })

  it('hides the repository title for an empty filter while reserving its layout slot', async () => {
    const clean = row('/repo/.agents/worktrees/feat-clean', { branch: 'feat-clean' })
    const api = {
      list: vi.fn().mockResolvedValue({ ok: true, value: snapshot([clean]) }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    const findTab = (prefix: string) => renderer.root.findAll(node =>
      node.type === 'button' && node.props.role === 'tab' && labelOf(node).startsWith(prefix))[0]
    expect(labelOf(renderer.root.findByProps({ className: 'wtm-group-title' }))).toContain('repo')
    await act(async () => { findTab('Missing')!.props.onClick() })
    expect(JSON.stringify(renderer.toJSON())).toContain('No worktrees match this filter.')
    expect(renderer.root.findAllByProps({ className: 'wtm-group-title' })).toHaveLength(0)
    expect(renderer.root.findAllByProps({ className: 'wtm-empty-slot' })).toHaveLength(1)
    expect(renderer.root.findAllByProps({ className: 'wtm-empty' })).toHaveLength(1)
    expect(renderer.root.findAllByProps({ className: 'wtm-list' })).toHaveLength(0)
    await act(async () => { findTab('All')!.props.onClick() })
    expect(JSON.stringify(renderer.toJSON())).toContain('feat-clean')
    expect(renderer.root.findAllByProps({ className: 'wtm-group-title' })).toHaveLength(1)
    expect(renderer.root.findAllByProps({ className: 'wtm-empty' })).toHaveLength(0)
    await act(async () => { renderer.unmount() })
  })

  it('shows the environment summary row and expands that worktree in the panel', async () => {
    const match: SessionWorktreeMatch = {
      sessionId: 'session-env',
      worktree: row('/repo/.agents/worktrees/feat-demo', {
        branch: 'feat-demo',
        meta: { status: 'review', note: 'Ready for review', updatedAt: 1 },
      }),
    }
    const api = { sessionWorktree: vi.fn().mockResolvedValue({ ok: true, value: match }) }
    const navigation = { focusPath: null as string | null }
    const openPanel = vi.fn()
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreeEnvironmentRow
          t={t}
          api={api as any}
          sessionId="session-env"
          navigation={navigation}
          openPanel={openPanel}
        />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    const text = JSON.stringify(renderer.toJSON())
    expect(text).toContain('Worktree')
    expect(text).toContain('In review')
    expect(text).toContain('Ready for review')
    expect(text).toContain('View in panel')
    const button = renderer.root.findByProps({ className: 'wtm-env-row' })
    await act(async () => { button.props.onClick() })
    expect(navigation.focusPath).toBe('/repo/.agents/worktrees/feat-demo')
    expect(openPanel).toHaveBeenCalledTimes(1)
    await act(async () => { renderer.unmount() })
  })

  it('never renders rows from the previous workspace while the new workspace loads', async () => {
    const first = snapshot([row('/repo/.agents/worktrees/feat-old', { branch: 'feat-old' })])
    first.workspaces = [{ id: 'ws-1', title: 'One' }, { id: 'ws-2', title: 'Two' }]
    const second = snapshot([row('/repo/.agents/worktrees/feat-new', { branch: 'feat-new' })])
    second.workspaceId = 'ws-2'
    second.workspaceTitle = 'Two'
    second.workspaces = first.workspaces
    let resolveSecond!: (value: unknown) => void
    const api = {
      list: vi.fn()
        .mockResolvedValueOnce({ ok: true, value: first })
        .mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve })),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(JSON.stringify(renderer.toJSON())).toContain('feat-old')

    const select = renderer.root.findByProps({ className: 'wtm-select' })
    await act(async () => {
      select.props.onChange({ target: { value: 'ws-2' } })
    })
    const pendingText = JSON.stringify(renderer.toJSON())
    expect(pendingText).not.toContain('feat-old')
    expect(pendingText).toContain('wtm-skeleton')

    await act(async () => {
      resolveSecond({ ok: true, value: second })
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(JSON.stringify(renderer.toJSON())).toContain('feat-new')
    expect(JSON.stringify(renderer.toJSON())).not.toContain('feat-old')
    await act(async () => { renderer.unmount() })
  })

  it('discards a note draft on Escape without persisting it', async () => {
    const worktree = row('/repo/.agents/worktrees/feat-note', { branch: 'feat-note' })
    const api = {
      list: vi.fn().mockResolvedValue({ ok: true, value: snapshot([worktree]) }),
      updateMeta: vi.fn().mockResolvedValue({ ok: true, value: { note: '', updatedAt: 1 } }),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    await act(async () => {
      renderer.root.findByProps({ 'data-worktree-path': worktree.path })
        .findByProps({ className: 'wtm-row-head' }).props.onClick()
    })
    const input = renderer.root.findByProps({ 'aria-label': 'Note' })
    await act(async () => { input.props.onChange({ target: { value: 'draft note' } }) })
    const edited = renderer.root.findByProps({ 'aria-label': 'Note' })
    const blurTarget = { blur: () => { edited.props.onBlur() } }
    await act(async () => {
      edited.props.onKeyDown({ key: 'Escape', currentTarget: blurTarget })
    })
    expect(api.updateMeta).not.toHaveBeenCalled()
    expect(renderer.root.findByProps({ 'aria-label': 'Note' }).props.value).toBe('')
    await act(async () => { renderer.unmount() })
  })

  it('starts a new session without a workspace filter in All workspaces and forwards an explicit workspace', async () => {
    const first = snapshot([])
    first.workspaces = [{ id: 'ws-1', title: 'One' }, { id: 'ws-2', title: 'Two' }]
    const second = snapshot([])
    second.workspaceId = 'ws-2'
    second.workspaceTitle = 'Two'
    second.workspaces = first.workspaces
    const api = {
      list: vi.fn()
        .mockResolvedValueOnce({ ok: true, value: first })
        .mockResolvedValue({ ok: true, value: second }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    const startSession = vi.fn()
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} startSession={startSession} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    const text = JSON.stringify(renderer.toJSON())
    expect(text).toContain('No worktrees in this workspace yet')
    const button = renderer.root.findAllByType('button').find(candidate => labelOf(candidate).includes('New session'))
    expect(button).toBeDefined()
    await act(async () => { button!.props.onClick() })
    expect(startSession).toHaveBeenLastCalledWith(undefined)
    const select = renderer.root.findByProps({ 'aria-label': 'Workspace' })
    await act(async () => {
      select.props.onChange({ target: { value: 'ws-2' } })
    })
    await flush()
    const explicitButton = renderer.root.findAllByType('button').find(candidate => labelOf(candidate).includes('New session'))
    expect(explicitButton).toBeDefined()
    await act(async () => { explicitButton!.props.onClick() })
    expect(startSession).toHaveBeenLastCalledWith('ws-2')
    await act(async () => { renderer.unmount() })
  })

  it('does not offer deletion of a locked worktree and explains how to unlock it', async () => {
    const locked = row('/repo/.agents/worktrees/feat-locked', { branch: 'feat-locked', locked: true })
    const api = {
      list: vi.fn().mockResolvedValue({ ok: true, value: snapshot([locked]) }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    await act(async () => {
      renderer.root.findByProps({ 'data-worktree-path': locked.path })
        .findByProps({ className: 'wtm-row-head' }).props.onClick()
    })
    const text = JSON.stringify(renderer.toJSON())
    expect(text).toContain('Locked')
    expect(text).toContain('git worktree unlock')
    const rowNode = renderer.root.findByProps({ 'data-worktree-path': locked.path })
    const labels = rowNode.findAllByType('button').map(candidate => labelOf(candidate))
    expect(labels.some(label => label.includes('Delete worktree'))).toBe(false)
    await act(async () => { renderer.unmount() })
  })

  it('shows a pending reservation and logical parent as read-only and refuses deletion while reserved', async () => {
    const reservation = {
      id: 'reservation-1',
      path: '/repo/.agents/worktrees/feat-reserved',
      owner: 'dispatch-1',
      label: 'Worker: feature',
      sessionId: 'worker-1',
      createdAt: Date.now(),
      expiresAt: Date.now() + 300_000,
    }
    const reserved = row('/repo/.agents/worktrees/feat-reserved', {
      branch: 'feat-reserved',
      reservation,
      meta: { note: '', updatedAt: 0, parentPath: '/repo/.agents/worktrees/parent' },
    })
    const api = {
      list: vi.fn().mockResolvedValue({ ok: true, value: snapshot([reserved]) }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(JSON.stringify(renderer.toJSON())).toContain('Reserved')
    expect(renderer.root.findByProps({ 'data-worktree-path': reserved.path })
      .findByProps({ className: 'wtm-usage is-reserved' })).toBeDefined()
    await act(async () => {
      renderer.root.findByProps({ 'data-worktree-path': reserved.path })
        .findByProps({ className: 'wtm-row-head' }).props.onClick()
    })
    const text = JSON.stringify(renderer.toJSON())
    expect(text).toContain('Parent worktree')
    expect(text).toContain('/repo/.agents/worktrees/parent')
    expect(text).toContain('Worker: feature')
    expect(text).toContain('expires')
    expect(text).toContain('reserved for a session that has not entered it yet')
    expect(text).toContain('My labels')

    const deleteButton = renderer.root.findByProps({ 'data-worktree-path': reserved.path })
      .findAllByType('button').find(candidate => labelOf(candidate).includes('Delete worktree'))
    expect(deleteButton).toBeDefined()
    await act(async () => { deleteButton!.props.onClick() })
    await flush()
    const dialog = renderer.root.findByProps({ role: 'dialog' })
    const modalText = labelOf(dialog)
    expect(modalText).toContain('Cannot delete')
    expect(modalText).toContain('reserved for Worker: feature')
    const modalButtons = dialog.findAllByType('button').map(candidate => labelOf(candidate))
    expect(modalButtons.some(label => label.includes('Delete worktree'))).toBe(false)
    expect(api.remove).not.toHaveBeenCalled()
    await act(async () => { renderer.unmount() })
  })

  it('ignores a late delete-refresh response from the previous workspace', async () => {
    const first = snapshot([row('/repo/.agents/worktrees/feat-old', { branch: 'feat-old' })])
    first.workspaces = [{ id: 'ws-1', title: 'One' }, { id: 'ws-2', title: 'Two' }]
    const second = snapshot([row('/repo/.agents/worktrees/feat-new', { branch: 'feat-new' })])
    second.workspaceId = 'ws-2'
    second.workspaceTitle = 'Two'
    second.workspaces = first.workspaces
    let resolveOldRefresh!: (value: unknown) => void
    const oldRefresh = new Promise(resolve => { resolveOldRefresh = resolve })
    const api = {
      list: vi.fn()
        .mockResolvedValueOnce({ ok: true, value: first })
        .mockImplementationOnce(() => oldRefresh)
        .mockResolvedValueOnce({ ok: true, value: second }),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    await act(async () => {
      renderer.root.findByProps({ 'data-worktree-path': first.worktrees[0]!.path })
        .findByProps({ className: 'wtm-row-head' }).props.onClick()
    })
    const deleteButton = renderer.root.findByProps({ 'data-worktree-path': first.worktrees[0]!.path })
      .findAllByType('button').find(candidate => labelOf(candidate).includes('Delete worktree'))
    expect(deleteButton).toBeDefined()
    await act(async () => { deleteButton!.props.onClick() })
    expect(api.list).toHaveBeenCalledTimes(2)
    const select = renderer.root.findByProps({ 'aria-label': 'Workspace' })
    expect(select.props.disabled).toBe(true)
    await act(async () => {
      select.props.onChange({ target: { value: 'ws-2' } })
    })
    await flush()
    expect(JSON.stringify(renderer.toJSON())).toContain('feat-new')
    await act(async () => {
      resolveOldRefresh({ ok: true, value: first })
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    const after = JSON.stringify(renderer.toJSON())
    expect(after).toContain('feat-new')
    expect(after).not.toContain('feat-old')
    expect(after).not.toContain('"className":"wtm-skeleton"')
    await act(async () => { renderer.unmount() })
  })

  it('keeps the delete dialog height stable while its refresh runs', async () => {
    const clean = row('/repo/.agents/worktrees/feat-clean', { branch: 'feat-clean' })
    const current = snapshot([clean])
    let resolveRefresh!: (value: unknown) => void
    const pendingRefresh = new Promise(resolve => { resolveRefresh = resolve })
    const api = {
      list: vi.fn()
        .mockResolvedValueOnce({ ok: true, value: current })
        .mockImplementationOnce(() => pendingRefresh),
      updateMeta: vi.fn(),
      remove: vi.fn(),
      sessionWorktree: vi.fn(),
    }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreePanel t={t} api={api as any} navigation={{ focusPath: null }} openSession={() => {}} />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    await act(async () => {
      renderer.root.findByProps({ 'data-worktree-path': clean.path })
        .findByProps({ className: 'wtm-row-head' }).props.onClick()
    })
    const deleteButton = renderer.root.findByProps({ 'data-worktree-path': clean.path })
      .findAllByType('button').find(candidate => labelOf(candidate).includes('Delete worktree'))
    expect(deleteButton).toBeDefined()
    await act(async () => { deleteButton!.props.onClick() })
    expect(renderer.root.findAllByProps({ className: 'wtm-select-caret' }).length).toBeGreaterThanOrEqual(2)

    const checkingDialog = renderer.root.findByProps({ role: 'dialog' })
    expect(checkingDialog.props['aria-busy']).toBe(true)
    const paragraphsWhileChecking = checkingDialog.findAllByType('p')
    expect(paragraphsWhileChecking).toHaveLength(1)
    expect(paragraphsWhileChecking[0]!.props.className).toBeUndefined()
    const checkingButton = checkingDialog.findAllByType('button')
      .find(candidate => labelOf(candidate).includes('Checking…'))
    expect(checkingButton).toBeDefined()
    expect(checkingButton!.props.disabled).toBe(true)

    await act(async () => {
      resolveRefresh({ ok: true, value: current })
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    const settledDialog = renderer.root.findByProps({ role: 'dialog' })
    expect(settledDialog.props['aria-busy']).toBe(false)
    expect(settledDialog.findAllByType('p')).toHaveLength(1)
    const confirmButton = settledDialog.findAllByType('button')
      .find(candidate => labelOf(candidate).includes('Delete worktree'))
    expect(confirmButton).toBeDefined()
    expect(confirmButton!.props.disabled).toBe(false)
    await act(async () => { renderer.unmount() })
  })

  it('renders nothing for a session outside a managed worktree', async () => {
    const api = { sessionWorktree: vi.fn().mockResolvedValue({ ok: true, value: null }) }
    let renderer!: ReactTestRenderer
    await act(async () => {
      renderer = create(
        <WorktreeEnvironmentRow
          t={t}
          api={api as any}
          sessionId="session-plain"
          navigation={{ focusPath: null }}
          openPanel={() => {}}
        />,
      )
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(renderer.toJSON()).toBeNull()
    await act(async () => { renderer.unmount() })
  })
})
