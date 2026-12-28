import { execFile } from 'node:child_process'
import { mkdtemp, mkdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorktreeLeaseAccess } from '../src/access.ts'
import { WorktreeManagerCore } from '../src/core.ts'
import type { SessionQueryLike, WorkspaceRegistryLike } from '../src/core.ts'
import { WorktreeManagerError } from '../src/errors.ts'
import { removeGitWorktree } from '../src/git.ts'
import { findLinkedWorktreeRoot, LeaseCoordinator, validateWorktreePath } from '../src/leases.ts'
import { MetaStore } from '../src/meta.ts'
import type { WorktreeRow } from '../src/types.ts'

const exec = promisify(execFile)

async function git(cwd: string, ...args: string[]): Promise<string> {
  const { stdout } = await exec('git', ['-C', cwd, ...args], { encoding: 'utf8' })
  return stdout
}

interface FakeSession {
  cwd: string
  live: boolean
  title: string
}

class FakeSessionQuery implements SessionQueryLike {
  readonly sessions = new Map<string, FakeSession>()
  readonly observed: string[] = []
  readonly titled: string[] = []

  set(sessionId: string, session: FakeSession): void {
    this.sessions.set(sessionId, session)
  }

  async listSessions(): Promise<{ header: { id: string; cwd?: string }; live: boolean }[]> {
    return [...this.sessions].map(([id, session]) => ({ header: { id, cwd: session.cwd }, live: session.live }))
  }

  async observeSession(sessionId: string, options?: { readonly signal?: AbortSignal }): Promise<any> {
    options?.signal?.throwIfAborted()
    this.observed.push(sessionId)
    const session = this.sessions.get(sessionId)
    if (session === undefined) throw new Error(`unknown session ${sessionId}`)
    return {
      data: {
        getState: (key: string) => key === 'workingDirectory' ? { value: session.cwd } : undefined,
      },
      [Symbol.dispose]: () => {},
    }
  }

  async readTitleSnapshots(ids: readonly string[]): Promise<any[]> {
    this.titled.push(...ids)
    return ids.map(sessionId => {
      const session = this.sessions.get(sessionId)
      return session === undefined
        ? { sessionId, status: 'rejected' as const }
        : { sessionId, status: 'fulfilled' as const, value: { title: { title: session.title } } }
    })
  }
}

describe('worktree manager core', () => {
  let tempRoot: string
  let repoRoot: string
  let stateRoot: string
  let leases: LeaseCoordinator
  let meta: MetaStore
  let sessionQuery: FakeSessionQuery
  let core: WorktreeManagerCore
  let registry: WorkspaceRegistryLike

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'wtm-core-'))
    repoRoot = await canonical(join(tempRoot, 'repo'))
    await mkdir(repoRoot)
    repoRoot = await canonical(repoRoot)
    await git(repoRoot, 'init', '-q', '-b', 'main')
    await git(repoRoot, 'config', 'user.email', 'wtm@example.test')
    await git(repoRoot, 'config', 'user.name', 'Worktree Test')
    await writeFile(join(repoRoot, 'tracked.txt'), 'one\ntwo\n')
    await git(repoRoot, 'add', 'tracked.txt')
    await git(repoRoot, 'commit', '-qm', 'initial')
    stateRoot = join(tempRoot, 'state')
    leases = new LeaseCoordinator(stateRoot)
    meta = new MetaStore(join(stateRoot, 'meta'))
    sessionQuery = new FakeSessionQuery()
    registry = {
      list: () => [{ id: 'ws-1', title: 'Test workspace', defaultEnvironmentId: 'env-1' }],
      resolveBySession: sessionId => sessionQuery.sessions.has(sessionId)
        ? { id: 'ws-1', title: 'Test workspace', defaultEnvironmentId: 'env-1' }
        : undefined,
      environments: {
        require: () => ({ resources: [{ kind: 'dir', path: repoRoot }] }),
      },
    }
    core = new WorktreeManagerCore({ registry, sessionQuery, leases, meta })
  })

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true })
  })

  async function addWorktree(name: string, branch = `feat-${name}`): Promise<string> {
    const path = join(tempRoot, name)
    await git(repoRoot, 'worktree', 'add', '-q', '-b', branch, path)
    return canonical(path)
  }

  async function rowFor(path: string): Promise<WorktreeRow | undefined> {
    const snapshot = await core.list({ workspaceId: 'ws-1' })
    return snapshot.worktrees.find(row => row.path === path)
  }

  it('lists dirty stats, metadata, live holders and associated sessions', async () => {
    const worktree = await addWorktree('feature')
    await writeFile(join(worktree, 'feature.txt'), 'feature\n')
    await git(worktree, 'add', 'feature.txt')
    await git(worktree, 'commit', '-qm', 'feature work')
    await writeFile(join(worktree, 'tracked.txt'), 'one\nchanged\n')
    await writeFile(join(worktree, 'new.txt'), 'new\n')
    sessionQuery.set('session-1', { cwd: worktree, live: true, title: 'Panel work' })
    const lease = await leases.acquireHolder(worktree, 'session-1')
    try {
      await core.updateMeta({ path: worktree, status: 'in_progress', note: 'Building the panel' })
      const snapshot = await core.list({ workspaceId: 'ws-1' })
      expect(snapshot.workspaceId).toBe('ws-1')
      expect(snapshot.repos).toHaveLength(1)
      expect(snapshot.worktrees).toHaveLength(1)
      const row = snapshot.worktrees[0]!
      expect(row.path).toBe(worktree)
      expect(row.branch).toBe('feat-feature')
      expect(row.missing).toBe(false)
      expect(row.dirty).toMatchObject({ files: 2, untracked: 1 })
      expect(row.dirty!.insertions).toBeGreaterThanOrEqual(1)
      expect(row.holders).toEqual([{ sessionId: 'session-1', title: 'Panel work' }])
      expect(row.sessions).toEqual([{ sessionId: 'session-1', title: 'Panel work', live: true }])
      expect(row.meta).toMatchObject({ status: 'in_progress', note: 'Building the panel' })
      expect(row.baseBranch).toBe('main')
      expect(row.ahead).toBeGreaterThanOrEqual(1)
    } finally {
      await lease.release()
    }
  })

  it('refuses deletion while a live holder exists, then removes cleanly and keeps the branch', async () => {
    const worktree = await addWorktree('busy')
    const lease = await leases.acquireHolder(worktree, 'session-busy')
    await expect(core.remove({ path: worktree, repositoryRoot: repoRoot }))
      .rejects.toMatchObject({ code: 'worktree-manager/occupied' })
    expect((await stat(worktree)).isDirectory()).toBe(true)
    await lease.release()
    await core.updateMeta({ path: worktree, note: 'to delete' })
    const result = await core.remove({ path: worktree, repositoryRoot: repoRoot })
    expect(result).toMatchObject({ path: worktree, branch: 'feat-busy', branchRetained: true, registrationOnly: false })
    await expect(stat(worktree)).rejects.toMatchObject({ code: 'ENOENT' })
    const branches = await git(repoRoot, 'branch', '--list', '--format=%(refname:short)')
    expect(branches.split(/\r?\n/u)).toContain('feat-busy')
    expect((await git(repoRoot, 'worktree', 'list', '--porcelain')).includes(worktree)).toBe(false)
    expect(await meta.get(worktree)).toEqual({ note: '', updatedAt: 0 })
  })

  it('requires confirmDirty for uncommitted changes', async () => {
    const worktree = await addWorktree('dirty')
    await writeFile(join(worktree, 'tracked.txt'), 'changed\n')
    const refusal = await core.remove({ path: worktree, repositoryRoot: repoRoot }).catch(error => error)
    expect(refusal).toBeInstanceOf(WorktreeManagerError)
    expect(refusal.code).toBe('worktree-manager/dirty')
    expect(refusal.details.dirty.files).toBeGreaterThanOrEqual(1)
    expect((await stat(worktree)).isDirectory()).toBe(true)
    const result = await core.remove({ path: worktree, repositoryRoot: repoRoot, confirmDirty: true })
    expect(result.branchRetained).toBe(true)
    await expect(stat(worktree)).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await git(repoRoot, 'branch', '--list', 'feat-dirty')).toContain('feat-dirty')
  })

  it('cleans a missing checkout registration without touching its branch', async () => {
    const worktree = await addWorktree('missing')
    await rm(worktree, { recursive: true, force: true })
    const row = await rowFor(worktree)
    expect(row?.missing).toBe(true)
    const result = await core.remove({ path: worktree, repositoryRoot: repoRoot })
    expect(result).toMatchObject({ registrationOnly: true, branch: 'feat-missing', branchRetained: true })
    expect(await git(repoRoot, 'branch', '--list', 'feat-missing')).toContain('feat-missing')
    expect(await git(repoRoot, 'worktree', 'list', '--porcelain')).not.toContain(worktree)
  })

  it('locates a session by effective working directory and accepts metadata updates', async () => {
    const worktree = await addWorktree('locate')
    sessionQuery.set('session-locate', { cwd: worktree, live: false, title: 'Locate me' })
    const match = await core.locateSession({ sessionId: 'session-locate' })
    expect(match?.worktree.path).toBe(worktree)
    expect(match?.worktree.sessions[0]).toMatchObject({ sessionId: 'session-locate', title: 'Locate me', live: false })
    expect(await core.locateSession({ sessionId: 'unknown-session' })).toBeNull()
    const cleared = await core.updateMeta({ path: worktree, status: 'review' })
    expect(cleared.status).toBe('review')
    const empty = await core.updateMeta({ path: worktree, status: null, note: 'line one\nline two' })
    expect(empty.status).toBeUndefined()
    expect(empty.note).toBe('line one line two')
    await expect(core.updateMeta({ path: worktree, note: 'x'.repeat(501) }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-argument' })
  })

  it('treats submodules as non-linked directories but keeps the enclosing linked worktree protected', async () => {
    let origin = join(tempRoot, 'sub-origin')
    await mkdir(origin)
    origin = await canonical(origin)
    await git(origin, 'init', '-q', '-b', 'main')
    await git(origin, 'config', 'user.email', 'wtm@example.test')
    await git(origin, 'config', 'user.name', 'Worktree Test')
    await writeFile(join(origin, 'sub.txt'), 'submodule\n')
    await git(origin, 'add', 'sub.txt')
    await git(origin, 'commit', '-qm', 'submodule content')

    await git(repoRoot, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', origin, 'vendor/sub')
    await git(repoRoot, 'commit', '-qm', 'add submodule')
    const mainSubmodule = await canonical(join(repoRoot, 'vendor', 'sub'))
    expect(await findLinkedWorktreeRoot(mainSubmodule)).toBeNull()
    await expect(validateWorktreePath(mainSubmodule)).rejects.toMatchObject({ code: 'worktree-manager/not-found' })

    let current = repoRoot
    const access = new WorktreeLeaseAccess(leases, { get: () => current, host: () => undefined }, {
      resolve: async (path: string) => canonical(path),
      processPath: (target: unknown) => String(target),
    })
    const agent = { id: 'session-sub', session: { id: 'session-sub' } }
    await access.access(
      { agent, path: mainSubmodule, signal: new AbortController().signal },
      async () => { current = mainSubmodule; return mainSubmodule },
    )
    expect(access.holds('session-sub')).toBe(false)
    await access.dispose()

    const worktree = await addWorktree('with-submodule')
    await git(worktree, '-c', 'protocol.file.allow=always', 'submodule', 'update', '--init', '-q')
    const nestedSubmodule = await canonical(join(worktree, 'vendor', 'sub'))
    expect(await findLinkedWorktreeRoot(nestedSubmodule)).toBe(worktree)

    const nestedAccess = new WorktreeLeaseAccess(leases, { get: () => worktree, host: () => undefined }, {
      resolve: async (path: string) => canonical(path),
      processPath: (target: unknown) => String(target),
    })
    const nestedAgent = { id: 'session-nested', session: { id: 'session-nested' } }
    await nestedAccess.attach(nestedAgent)
    const nestedResult = await nestedAccess.access(
      { agent: nestedAgent, path: nestedSubmodule, signal: new AbortController().signal },
      async () => nestedSubmodule,
    )
    expect(nestedResult).toBe(nestedSubmodule)
    expect((await leases.holders(worktree)).map(holder => holder.sessionId)).toEqual(['session-nested'])
    await nestedAccess.dispose()
  })

  it('keeps the enclosing linked worktree protected for a Session in a nested ordinary repository', async () => {
    const worktree = await addWorktree('with-nested-repo')
    const nested = join(worktree, 'nested')
    await mkdir(nested)
    await git(nested, 'init', '-q', '-b', 'main')
    expect(await findLinkedWorktreeRoot(nested)).toBe(worktree)
    let current = worktree
    const access = new WorktreeLeaseAccess(leases, { get: () => current, host: () => undefined }, {
      resolve: async (path: string) => canonical(path),
      processPath: (target: unknown) => String(target),
    })
    const agent = { id: 'session-inner-repo', session: { id: 'session-inner-repo' } }
    await access.access(
      { agent, path: nested, signal: new AbortController().signal },
      async () => { current = nested; return nested },
    )
    expect(access.holds('session-inner-repo')).toBe(true)
    expect((await leases.holders(worktree)).map(holder => holder.sessionId)).toEqual(['session-inner-repo'])
    await expect(core.remove({ path: worktree, repositoryRoot: repoRoot, confirmDirty: true }))
      .rejects.toMatchObject({ code: 'worktree-manager/occupied' })
    expect((await stat(nested)).isDirectory()).toBe(true)
    await access.dispose()
  })

  it('refuses removal of a locked worktree until it is unlocked', async () => {
    const worktree = await addWorktree('locked')
    await git(repoRoot, 'worktree', 'lock', '--reason', 'keep for review', worktree)
    await expect(core.remove({ path: worktree, repositoryRoot: repoRoot }))
      .rejects.toMatchObject({ code: 'worktree-manager/locked' })
    expect((await stat(worktree)).isDirectory()).toBe(true)
    expect(await rowFor(worktree)).toMatchObject({ locked: true })
    await git(repoRoot, 'worktree', 'unlock', worktree)
    await expect(core.remove({ path: worktree, repositoryRoot: repoRoot }))
      .resolves.toMatchObject({ branch: 'feat-locked', branchRetained: true })
  })

  it('does not force-remove a checkout that became dirty after a clean inspection', async () => {
    const clean = await addWorktree('no-force-clean')
    await removeGitWorktree(repoRoot, clean)
    await expect(stat(clean)).rejects.toMatchObject({ code: 'ENOENT' })

    const dirty = await addWorktree('no-force-dirty')
    await writeFile(join(dirty, 'tracked.txt'), 'changed after inspection\n')
    await expect(removeGitWorktree(repoRoot, dirty)).rejects.toThrow(/modified or untracked/u)
    expect((await stat(dirty)).isDirectory()).toBe(true)
    await removeGitWorktree(repoRoot, dirty, undefined, true)
    await expect(stat(dirty)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('rejects unknown workspaces with a structured code', async () => {
    await expect(core.list({ workspaceId: 'missing' })).rejects.toMatchObject({
      code: 'worktree-manager/workspace-not-found',
      details: { workspaceId: 'missing' },
    })
  })

  it('lists worktrees across all workspaces by default and deduplicates shared repositories', async () => {
    const firstWorktree = await addWorktree('all-first')
    const secondRepoPath = join(tempRoot, 'second-repo')
    await mkdir(secondRepoPath)
    const secondRepo = await canonical(secondRepoPath)
    await git(secondRepo, 'init', '-q', '-b', 'main')
    await git(secondRepo, 'config', 'user.email', 'wtm@example.test')
    await git(secondRepo, 'config', 'user.name', 'Worktree Test')
    await writeFile(join(secondRepo, 'tracked.txt'), 'second\n')
    await git(secondRepo, 'add', 'tracked.txt')
    await git(secondRepo, 'commit', '-qm', 'second initial')
    const secondWorktreePath = join(tempRoot, 'all-second-wt')
    await git(secondRepo, 'worktree', 'add', '-q', '-b', 'feat-second', secondWorktreePath)
    const secondWorktree = await canonical(secondWorktreePath)

    registry = {
      list: () => [
        { id: 'ws-1', title: 'First', defaultEnvironmentId: 'env-first' },
        { id: 'ws-2', title: 'Second', defaultEnvironmentId: 'env-second' },
        { id: 'ws-3', title: 'Duplicate', defaultEnvironmentId: 'env-first' },
      ],
      environments: {
        require: id => ({
          resources: [{ kind: 'dir', path: id === 'env-first' ? repoRoot : secondRepo }],
        }),
      },
    }
    core = new WorktreeManagerCore({ registry, sessionQuery, leases, meta })

    const all = await core.list()
    expect(all.workspaceId).toBeNull()
    expect(all.workspaceTitle).toBe('All workspaces')
    expect(all.workspaces.map(workspace => workspace.id)).toEqual(['ws-1', 'ws-2', 'ws-3'])
    expect(all.repos.map(repo => repo.root)).toEqual([repoRoot, secondRepo])
    expect(all.worktrees).toHaveLength(2)
    expect(all.worktrees.map(row => row.path).sort()).toEqual([firstWorktree, secondWorktree].sort())

    const onlySecond = await core.list({ workspaceId: 'ws-2' })
    expect(onlySecond.workspaceId).toBe('ws-2')
    expect(onlySecond.workspaceTitle).toBe('Second')
    expect(onlySecond.repos.map(repo => repo.root)).toEqual([secondRepo])
    expect(onlySecond.worktrees.map(row => row.path)).toEqual([secondWorktree])
  })

  it('associates sessions without restoring cold session logs', async () => {
    const worktree = await addWorktree('cold-sessions')
    sessionQuery.set('session-live', { cwd: worktree, live: true, title: 'Live session' })
    sessionQuery.set('session-cold', { cwd: repoRoot, live: false, title: 'Cold session' })
    core = new WorktreeManagerCore({
      registry,
      sessionQuery,
      leases,
      meta,
      sessionProjections: () => ({
        getProjectionsFromCache: (header, keys) => header.id === 'session-cold'
          ? {
              values: {
                ...keys?.includes('workingDirectory') ? { workingDirectory: worktree } : {},
                ...keys?.includes('title') ? { title: 'Cold session' } : {},
              },
            }
          : undefined,
      }),
    })
    sessionQuery.observed.length = 0
    sessionQuery.titled.length = 0
    const snapshot = await core.list()
    const row = snapshot.worktrees.find(candidate => candidate.path === worktree)
    expect(row?.sessions).toEqual([
      { sessionId: 'session-cold', title: 'Cold session', live: false },
      { sessionId: 'session-live', title: 'Live session', live: true },
    ])
    expect(sessionQuery.observed).toEqual(['session-live'])
    expect(sessionQuery.titled).toEqual(['session-live'])
  })

  it('associates a Session whose recorded working directory uses a symlink spelling', async () => {
    const worktree = await addWorktree('symlinked-session')
    const alias = join(tempRoot, 'alias')
    await symlink(tempRoot, alias)
    const aliasedWorktree = join(alias, 'symlinked-session')
    sessionQuery.set('session-live-link', { cwd: aliasedWorktree, live: true, title: 'Live alias' })
    sessionQuery.set('session-cold-link', { cwd: aliasedWorktree, live: false, title: 'Cold alias' })
    const lease = await leases.acquireHolder(worktree, 'session-live-link')
    try {
      const snapshot = await core.list({ fresh: true })
      const row = snapshot.worktrees.find(candidate => candidate.path === worktree)
      expect(row?.holders.map(holder => holder.sessionId)).toEqual(['session-live-link'])
      expect(row?.sessions).toEqual([
        { sessionId: 'session-cold-link', title: 'Cold alias', live: false },
        { sessionId: 'session-live-link', title: 'Live alias', live: true },
      ])
      const located = await core.locateSession({ sessionId: 'session-live-link' })
      expect(located?.worktree.path).toBe(worktree)
    } finally {
      await lease.release()
    }
  })

  it('reuses a short-lived inventory snapshot while fresh and metadata writes invalidate it', async () => {
    const worktree = await addWorktree('cached-inventory')
    const first = await core.list()
    expect(first.worktrees.find(row => row.path === worktree)?.dirty?.files).toBe(0)
    await writeFile(join(worktree, 'new.txt'), 'new\n')
    const cached = await core.list()
    expect(cached.generatedAt).toBe(first.generatedAt)
    expect(cached.worktrees.find(row => row.path === worktree)?.dirty?.files).toBe(0)
    const fresh = await core.list({ fresh: true })
    expect(fresh.worktrees.find(row => row.path === worktree)?.dirty?.files).toBe(1)
    await core.updateMeta({ path: worktree, note: 'cached note' })
    const afterMeta = await core.list()
    expect(afterMeta.worktrees.find(row => row.path === worktree)?.meta.note).toBe('cached note')
  })
})

describe('exclusive holder and gate protocol', () => {
  let tempRoot: string
  let repoRoot: string
  let worktree: string
  let stateRoot: string
  let leases: LeaseCoordinator

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'wtm-lease-'))
    repoRoot = await canonical(join(tempRoot, 'repo'))
    await mkdir(repoRoot)
    repoRoot = await canonical(repoRoot)
    await git(repoRoot, 'init', '-q', '-b', 'main')
    await git(repoRoot, 'config', 'user.email', 'wtm@example.test')
    await git(repoRoot, 'config', 'user.name', 'Worktree Test')
    await writeFile(join(repoRoot, 'a.txt'), 'a\n')
    await git(repoRoot, 'add', 'a.txt')
    await git(repoRoot, 'commit', '-qm', 'initial')
    worktree = await canonical(join(tempRoot, 'wt'))
    await git(repoRoot, 'worktree', 'add', '-q', '-b', 'feat', worktree)
    stateRoot = join(tempRoot, 'state')
    leases = new LeaseCoordinator(stateRoot)
  })

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true })
  })

  it('allows multiple sessions to hold separate holders and sees all of them', async () => {
    const first = await leases.acquireHolder(worktree, 'session-a')
    const second = await leases.acquireHolder(worktree, 'session-b')
    try {
      expect((await leases.holders(worktree)).map(holder => holder.sessionId)).toEqual(['session-a', 'session-b'])
    } finally {
      await first.release()
      await second.release()
    }
    expect(await leases.holders(worktree)).toEqual([])
  })

  it('blocks new entry while the removal gate is held and reports stale holders as free', async () => {
    const gate = await leases.acquireGateOrThrow(worktree, 100)
    await expect(leases.acquireHolder(worktree, 'session-c', undefined))
      .rejects.toMatchObject({ code: 'worktree-manager/busy' })
    await gate.release()
    const lease = await leases.acquireHolder(worktree, 'session-c')
    await lease.release()
    // A second manager instance can reuse a released (stale) holder file.
    const second = new LeaseCoordinator(stateRoot)
    const reacquired = await second.acquireHolder(worktree, 'session-c')
    await reacquired.release()
  })

  it('refuses a second live lease for the same Session from another manager instance', async () => {
    const first = await leases.acquireHolder(worktree, 'session-same')
    try {
      const other = new LeaseCoordinator(stateRoot)
      await expect(other.acquireHolder(worktree, 'session-same'))
        .rejects.toMatchObject({ code: 'worktree-manager/lease-busy' })
    } finally {
      await first.release()
    }
  })

  it('attaches a lease before the working-directory commit and releases it after leaving', async () => {
    let current = repoRoot
    const workingDirectory = {
      get: () => current,
      host: () => undefined,
    }
    const fs = {
      resolve: async (path: string) => path,
      processPath: (target: unknown) => String(target),
    }
    const access = new WorktreeLeaseAccess(leases, workingDirectory, fs)
    const agent = { id: 'session-access', session: { id: 'session-access' } }
    const target = await access.access(
      { agent, path: worktree, signal: new AbortController().signal },
      async () => { current = worktree; return worktree },
    )
    expect(target).toBe(worktree)
    expect(access.holds('session-access')).toBe(true)
    expect((await leases.holders(worktree)).map(holder => holder.sessionId)).toEqual(['session-access'])
    await access.access(
      { agent, path: repoRoot, signal: new AbortController().signal },
      async () => { current = repoRoot; return repoRoot },
    )
    expect(access.holds('session-access')).toBe(false)
    expect(await leases.holders(worktree)).toEqual([])
    await access.dispose()
  })

  it('keeps the old lease when the directory commit fails', async () => {
    let current = repoRoot
    const workingDirectory = {
      get: () => current,
      host: () => undefined,
    }
    const fs = {
      resolve: async (path: string) => path,
      processPath: (target: unknown) => String(target),
    }
    const access = new WorktreeLeaseAccess(leases, workingDirectory, fs)
    const agent = { id: 'session-fail', session: { id: 'session-fail' } }
    await expect(access.access(
      { agent, path: worktree, signal: new AbortController().signal },
      async () => { throw new Error('commit failed') },
    )).rejects.toThrow('commit failed')
    expect(access.holds('session-fail')).toBe(false)
    expect(await leases.holders(worktree)).toEqual([])
  })

  it('serializes attach and directory access so a new session acquires one lease', async () => {
    const current = worktree
    const workingDirectory = {
      get: () => current,
      host: () => undefined,
    }
    const fs = {
      resolve: async (path: string) => canonical(path),
      processPath: (target: unknown) => String(target),
    }
    const access = new WorktreeLeaseAccess(leases, workingDirectory, fs)
    const agent = { id: 'session-race', session: { id: 'session-race' } }
    const attaching = access.attach(agent)
    const accessing = access.access(
      { agent, path: null, signal: new AbortController().signal },
      async () => current,
    )
    await Promise.all([attaching, accessing])
    expect(access.holds('session-race')).toBe(true)
    const canonicalWorktree = await canonical(worktree)
    expect((await leases.holders(canonicalWorktree)).map(holder => holder.sessionId)).toEqual(['session-race'])
    await access.dispose()
    expect(await leases.holders(canonicalWorktree)).toEqual([])
  })
})

async function canonical(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch {
    return path
  }
}
