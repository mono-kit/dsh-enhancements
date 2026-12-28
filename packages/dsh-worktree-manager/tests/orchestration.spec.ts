import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorktreeLeaseAccess } from '../src/access.ts'
import { WorktreeManagerCore } from '../src/core.ts'
import type { SessionQueryLike, WorkspaceRegistryLike } from '../src/core.ts'
import { LeaseCoordinator } from '../src/leases.ts'
import { MetaStore } from '../src/meta.ts'
import type { WorktreeRow } from '../src/types.ts'

const exec = promisify(execFile)

async function git(cwd: string, ...args: string[]): Promise<string> {
  const { stdout } = await exec('git', ['-C', cwd, ...args], { encoding: 'utf8' })
  return stdout
}

const emptySessionQuery: SessionQueryLike = {
  listSessions: async () => [],
  observeSession: async () => { throw new Error('not used') },
  readTitleSnapshots: async () => [],
}

describe('worktree reservations and logical parent ownership', () => {
  let tempRoot: string
  let repoRoot: string
  let stateRoot: string
  let leases: LeaseCoordinator
  let meta: MetaStore
  let core: WorktreeManagerCore
  let registry: WorkspaceRegistryLike

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'wtm-orchestration-'))
    repoRoot = join(tempRoot, 'repo')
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
    registry = {
      list: () => [{ id: 'ws-1', title: 'Test workspace', defaultEnvironmentId: 'env-1' }],
      environments: {
        require: () => ({ resources: [{ kind: 'dir', path: repoRoot }] }),
      },
    }
    core = new WorktreeManagerCore({ registry, sessionQuery: emptySessionQuery, leases, meta })
  })

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true })
  })

  async function addWorktree(name: string, branch = `feat-${name}`): Promise<string> {
    const path = join(tempRoot, name)
    await git(repoRoot, 'worktree', 'add', '-q', '-b', branch, path)
    return canonical(path)
  }

  async function rowFor(path: string, fresh = false): Promise<WorktreeRow | undefined> {
    const snapshot = await core.list({ workspaceId: 'ws-1', ...fresh ? { fresh: true } : {} })
    return snapshot.worktrees.find(row => row.path === path)
  }

  it('reserves an idle worktree exclusively and renews for the same owner and Session', async () => {
    const worktree = await addWorktree('claimed')
    const reservation = await core.reserve({
      path: worktree,
      owner: 'dispatch-1',
      label: 'Worker: feature\nsecond line',
      sessionId: 'worker-1',
      ttlMs: 60_000,
    })
    expect(reservation).toMatchObject({
      path: worktree,
      owner: 'dispatch-1',
      label: 'Worker: feature second line',
      sessionId: 'worker-1',
    })
    expect(reservation.id).toMatch(/[0-9a-f-]{36}/u)
    expect(reservation.expiresAt - reservation.createdAt).toBe(60_000)
    expect((await rowFor(worktree))?.reservation).toEqual(reservation)

    await expect(core.reserve({
      path: worktree,
      owner: 'dispatch-2',
      sessionId: 'worker-2',
    })).rejects.toMatchObject({
      code: 'worktree-manager/reserved',
      details: { path: worktree, reservation: { id: reservation.id } },
    })
    await expect(core.reserve({
      path: worktree,
      owner: 'dispatch-1',
      sessionId: 'worker-2',
    })).rejects.toMatchObject({ code: 'worktree-manager/reserved' })

    const renewed = await core.reserve({
      path: worktree,
      owner: 'dispatch-1',
      label: 'Worker: renamed',
      sessionId: 'worker-1',
      ttlMs: 120_000,
    })
    expect(renewed.id).toBe(reservation.id)
    expect(renewed.createdAt).toBe(reservation.createdAt)
    expect(renewed.label).toBe('Worker: renamed')
    expect(renewed.expiresAt).toBeGreaterThan(reservation.expiresAt)
    expect((await rowFor(worktree))?.reservation?.expiresAt).toBe(renewed.expiresAt)
  })

  it('blocks removal while reserved and releases idempotently only for its owner', async () => {
    const worktree = await addWorktree('protected')
    const reservation = await core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' })
    await expect(core.remove({ path: worktree, repositoryRoot: repoRoot })).rejects.toMatchObject({
      code: 'worktree-manager/reserved',
      details: { path: worktree, reservation: { id: reservation.id } },
    })
    expect((await rowFor(worktree))?.missing).toBe(false)

    await expect(core.releaseReservation({ path: worktree, id: reservation.id, owner: 'someone-else' }))
      .rejects.toMatchObject({ code: 'worktree-manager/reservation-mismatch' })
    await expect(core.releaseReservation({ path: worktree, id: 'wrong-id', owner: 'dispatch-1' }))
      .rejects.toMatchObject({ code: 'worktree-manager/reservation-mismatch' })
    await expect(core.releaseReservation({ path: worktree, id: reservation.id, owner: 'dispatch-1' }))
      .resolves.toEqual({ released: true })
    await expect(core.releaseReservation({ path: worktree, id: reservation.id, owner: 'dispatch-1' }))
      .resolves.toEqual({ released: false })
    expect((await rowFor(worktree))?.reservation).toBeNull()

    const removed = await core.remove({ path: worktree, repositoryRoot: repoRoot })
    expect(removed).toMatchObject({ branch: 'feat-protected', branchRetained: true })
    await expect(rowFor(worktree, true)).resolves.toBeUndefined()
  })

  it('refuses to reserve a worktree that a live Session already holds', async () => {
    const worktree = await addWorktree('busy')
    const lease = await leases.acquireHolder(worktree, 'session-busy')
    try {
      await expect(core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' }))
        .rejects.toMatchObject({ code: 'worktree-manager/occupied' })
    } finally {
      await lease.release()
    }
    const reservation = await core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' })
    expect(reservation.path).toBe(worktree)
  })

  it('blocks other Sessions from entering and is consumed by the reserved Session', async () => {
    const worktree = await addWorktree('handoff')
    const reservation = await core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' })

    await expect(leases.acquireHolder(worktree, 'intruder')).rejects.toMatchObject({
      code: 'worktree-manager/reserved',
      details: { reservation: { id: reservation.id, sessionId: 'worker-1' } },
    })
    expect(await leases.holders(worktree)).toEqual([])
    expect(await leases.reservation(worktree)).toEqual(reservation)

    const lease = await leases.acquireHolder(worktree, 'worker-1')
    try {
      expect(await leases.reservation(worktree)).toBeNull()
      expect(await leases.holders(worktree)).toEqual([{ sessionId: 'worker-1' }])
      const row = await rowFor(worktree)
      expect(row?.reservation).toBeNull()
      expect(row?.holders).toEqual([{ sessionId: 'worker-1', title: null }])
    } finally {
      await lease.release()
    }
    await expect(core.releaseReservation({ path: worktree, id: reservation.id, owner: 'dispatch-1' }))
      .resolves.toEqual({ released: false })
  })

  it('keeps the working directory unchanged when entry is refused by a reservation', async () => {
    const worktree = await addWorktree('access')
    await core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' })
    let current = repoRoot
    const access = new WorktreeLeaseAccess(
      leases,
      { get: () => current, host: () => undefined },
      { resolve: async (path: string) => canonical(path), processPath: (target: unknown) => String(target) },
    )
    const intruder = { id: 'intruder', session: { id: 'intruder' } }
    await expect(access.access(
      { agent: intruder, path: worktree, signal: new AbortController().signal },
      async () => { current = worktree; return worktree },
    )).rejects.toMatchObject({ code: 'worktree-manager/reserved' })
    expect(current).toBe(repoRoot)
    expect(access.holds('intruder')).toBe(false)

    const worker = { id: 'worker-1', session: { id: 'worker-1' } }
    await access.access(
      { agent: worker, path: worktree, signal: new AbortController().signal },
      async () => { current = worktree; return worktree },
    )
    expect(current).toBe(worktree)
    expect(access.holds('worker-1')).toBe(true)
    expect(await leases.reservation(worktree)).toBeNull()
    expect((await leases.holders(worktree)).map(holder => holder.sessionId)).toEqual(['worker-1'])
    await access.dispose()
  })

  it('keeps the reservation when the reserved Session entry commit fails', async () => {
    const worktree = await addWorktree('failed-entry')
    const reservation = await core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' })
    let current = repoRoot
    const access = new WorktreeLeaseAccess(
      leases,
      { get: () => current, host: () => undefined },
      { resolve: async (path: string) => canonical(path), processPath: (target: unknown) => String(target) },
    )
    const worker = { id: 'worker-1', session: { id: 'worker-1' } }
    await expect(access.access(
      { agent: worker, path: worktree, signal: new AbortController().signal },
      async () => { throw new Error('commit failed') },
    )).rejects.toThrow('commit failed')
    expect(current).toBe(repoRoot)
    expect(access.holds('worker-1')).toBe(false)
    expect(await leases.holders(worktree)).toEqual([])
    expect(await leases.reservation(worktree)).toEqual(reservation)

    await access.access(
      { agent: worker, path: worktree, signal: new AbortController().signal },
      async () => { current = worktree; return worktree },
    )
    expect(access.holds('worker-1')).toBe(true)
    expect(await leases.holders(worktree)).toEqual([{ sessionId: 'worker-1' }])
    expect(await leases.reservation(worktree)).toBeNull()
    await access.dispose()
  })

  it('shares reservations between manager instances through the state directory', async () => {
    const worktree = await addWorktree('shared-state')
    const reservation = await core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' })
    const other = new LeaseCoordinator(stateRoot)
    await expect(other.acquireHolder(worktree, 'intruder')).rejects.toMatchObject({ code: 'worktree-manager/reserved' })
    expect(await other.reservation(worktree)).toEqual(reservation)
    await expect(other.releaseReservation(worktree, { id: reservation.id, owner: 'dispatch-1' }))
      .resolves.toEqual({ released: true })
    const lease = await other.acquireHolder(worktree, 'intruder')
    await lease.release()
  })

  it('expires an abandoned reservation and lets other Sessions enter or removal proceed', async () => {
    const worktree = await addWorktree('expiring')
    const reservation = await core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1', ttlMs: 40 })
    await sleep(90)
    expect(Date.now()).toBeGreaterThan(reservation.expiresAt)
    expect(await leases.reservation(worktree)).toBeNull()
    expect((await rowFor(worktree, true))?.reservation).toBeNull()
    const lease = await leases.acquireHolder(worktree, 'other-session')
    await lease.release()
    await expect(core.releaseReservation({ path: worktree, id: reservation.id, owner: 'dispatch-1' }))
      .resolves.toEqual({ released: false })
    await core.remove({ path: worktree, repositoryRoot: repoRoot })
    await expect(rowFor(worktree, true)).resolves.toBeUndefined()
  })

  it('rejects invalid reservation input with a structured error', async () => {
    const worktree = await addWorktree('invalid')
    await expect(core.reserve({ path: worktree, owner: '   ', sessionId: 'worker-1' }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-argument' })
    await expect(core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: '' }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-argument' })
    await expect(core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1', ttlMs: 0 }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-argument' })
    await expect(core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1', label: 'x'.repeat(201) }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-argument' })
    await expect(core.reserve({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1', ttlMs: 86_400_001 }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-argument' })
  })

  it('stores a canonical logical parent independently of the Git base and clears it explicitly', async () => {
    const parent = await addWorktree('parent')
    const child = await addWorktree('child')
    const set = await core.updateMeta({ path: child, parentPath: join(parent, '.', '..', 'parent') })
    expect(set.parentPath).toBe(parent)
    expect((await rowFor(child))?.meta.parentPath).toBe(parent)
    expect((await rowFor(child))?.baseBranch).toBe('main')

    const annotated = await core.updateMeta({ path: child, status: 'in_progress', note: 'Waiting on parent' })
    expect(annotated.parentPath).toBe(parent)
    expect(annotated.status).toBe('in_progress')

    const cleared = await core.updateMeta({ path: child, parentPath: null })
    expect(cleared.parentPath).toBeUndefined()
    expect(cleared.status).toBe('in_progress')
    expect((await rowFor(child))?.meta.parentPath).toBeUndefined()
  })

  it('rejects a missing, self or cyclic logical parent', async () => {
    const first = await addWorktree('first')
    const second = await addWorktree('second')
    await expect(core.updateMeta({ path: first, parentPath: first }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-parent' })
    await expect(core.updateMeta({ path: first, parentPath: join(tempRoot, 'missing') }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-parent' })
    await core.updateMeta({ path: first, parentPath: second })
    await expect(core.updateMeta({ path: second, parentPath: first }))
      .rejects.toMatchObject({ code: 'worktree-manager/invalid-parent' })
    expect((await rowFor(second))?.meta.parentPath).toBeUndefined()
  })

  it('serializes concurrent opposite parent assignments before they can form a cycle', async () => {
    const first = await addWorktree('race-first')
    const second = await addWorktree('race-second')
    const metaDirectory = join(stateRoot, 'meta-race')
    const firstMeta = new MetaStore(metaDirectory)
    const secondMeta = new MetaStore(metaDirectory)
    const originalUpdate = firstMeta.update.bind(firstMeta)
    let firstWriteStarted!: () => void
    const writeStarted = new Promise<void>(resolve => { firstWriteStarted = resolve })
    let releaseFirstWrite!: () => void
    const firstWriteGate = new Promise<void>(resolve => { releaseFirstWrite = resolve })
    let firstWrite = true
    firstMeta.update = async request => {
      if (firstWrite) {
        firstWrite = false
        firstWriteStarted()
        await firstWriteGate
      }
      return originalUpdate(request)
    }
    const firstCore = new WorktreeManagerCore({ registry, sessionQuery: emptySessionQuery, leases, meta: firstMeta })
    const secondCore = new WorktreeManagerCore({ registry, sessionQuery: emptySessionQuery, leases, meta: secondMeta })
    const firstUpdate = firstCore.updateMeta({ path: first, parentPath: second })
    await writeStarted
    // This manager has its own MetaStore, like a second Host process sharing
    // the state directory. It must wait instead of validating against the
    // pre-write graph.
    const secondUpdate = secondCore.updateMeta({ path: second, parentPath: first })
    await sleep(120)
    releaseFirstWrite()
    const [firstResult, secondResult] = await Promise.allSettled([firstUpdate, secondUpdate])
    expect(firstResult.status).toBe('fulfilled')
    expect(secondResult.status).toBe('rejected')
    if (secondResult.status === 'rejected') {
      expect(secondResult.reason).toMatchObject({ code: 'worktree-manager/invalid-parent' })
    }
    expect((await firstMeta.get(first)).parentPath).toBe(second)
    expect((await secondMeta.get(second)).parentPath).toBeUndefined()
  })

  it('places an idle worktree for a Session and records or clears its logical parent in one call', async () => {
    const parent = await addWorktree('coordinator')
    const child = await addWorktree('worker-placement')
    const placement = await core.place({
      path: child,
      owner: 'dispatch-1',
      label: 'Worker: child task',
      sessionId: 'worker-1',
      parentPath: parent,
      ttlMs: 60_000,
    })
    expect(placement.reservation).toMatchObject({ path: child, owner: 'dispatch-1', label: 'Worker: child task', sessionId: 'worker-1' })
    expect(placement.meta.parentPath).toBe(parent)
    const row = await rowFor(child)
    expect(row?.reservation?.id).toBe(placement.reservation.id)
    expect(row?.meta.parentPath).toBe(parent)

    const cleared = await core.place({
      path: child,
      owner: 'dispatch-1',
      sessionId: 'worker-1',
      parentPath: null,
    })
    expect(cleared.reservation.id).toBe(placement.reservation.id)
    expect(cleared.meta.parentPath).toBeUndefined()
    expect((await rowFor(child))?.meta.parentPath).toBeUndefined()

    const invalid = await addWorktree('invalid-parent-placement')
    await expect(core.place({
      path: invalid,
      owner: 'dispatch-2',
      sessionId: 'worker-2',
      parentPath: invalid,
    })).rejects.toMatchObject({ code: 'worktree-manager/invalid-parent' })
    expect((await rowFor(invalid, true))?.reservation).toBeNull()
  })
})

async function canonical(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch {
    return path
  }
}
