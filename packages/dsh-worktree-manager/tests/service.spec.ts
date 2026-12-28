import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Readable, Writable } from 'node:stream'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { LeaseCoordinator } from '../src/leases.ts'
import WorktreeManagerService, { HTTP_ROUTE_PREFIX } from '../src/service.ts'

const exec = promisify(execFile)

async function git(cwd: string, ...args: string[]): Promise<void> {
  await exec('git', ['-C', cwd, ...args], { encoding: 'utf8' })
}

async function canonical(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch {
    return path
  }
}

describe('worktree manager service lifecycle', () => {
  let tempRoot: string
  let repoRoot: string
  let worktree: string
  let stateRoot: string
  let previousStateDir: string | undefined
  let ctx: Context
  let fiber: Awaited<ReturnType<Context['plugin']>>
  let tools: Map<string, { execute(args: unknown, exec: unknown): Promise<unknown> }>

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'wtm-service-'))
    repoRoot = await canonical(join(tempRoot, 'repo'))
    await mkdir(repoRoot)
    await git(repoRoot, 'init', '-q', '-b', 'main')
    await git(repoRoot, 'config', 'user.email', 'wtm@example.test')
    await git(repoRoot, 'config', 'user.name', 'Worktree Test')
    await writeFile(join(repoRoot, 'tracked.txt'), 'initial\n')
    await git(repoRoot, 'add', 'tracked.txt')
    await git(repoRoot, 'commit', '-qm', 'initial')
    worktree = join(tempRoot, 'wt')
    await git(repoRoot, 'worktree', 'add', '-q', '-b', 'feat-service', worktree)
    worktree = await canonical(worktree)
    stateRoot = join(tempRoot, 'state')
    previousStateDir = process.env.DSH_WORKTREE_MANAGER_STATE_DIR
    process.env.DSH_WORKTREE_MANAGER_STATE_DIR = stateRoot

    ctx = new Context()
    tools = new Map()
    ctx.provide('tools', {
      register: (tool: { name: string; execute(args: unknown, exec: unknown): Promise<unknown> }) => {
        tools.set(tool.name, tool)
        return () => { tools.delete(tool.name) }
      },
    })
    ctx.provide('workspaceRegistry', {
      list: () => [{ id: 'ws-1', title: 'Workspace', defaultEnvironmentId: 'env-1' }],
      environments: { require: () => ({ resources: [{ kind: 'dir', path: repoRoot }] }) },
    })
    ctx.provide('sessionQuery', {
      listSessions: async () => [],
      observeSession: async () => { throw new Error('not used') },
      readTitleSnapshots: async () => [],
    })
    ctx.provide('workingDirectory', {
      get: (session: { id: string }) => session.id === 'session-appended' || session.id === 'session-blocked' ? worktree : repoRoot,
      host: () => undefined,
    })
    ctx.provide('fs', {
      resolve: async (path: string) => canonical(path),
      processPath: (target: unknown) => String(target),
    })
    fiber = await ctx.plugin(WorktreeManagerService)
  })

  afterEach(async () => {
    await fiber.dispose()
    if (previousStateDir === undefined) delete process.env.DSH_WORKTREE_MANAGER_STATE_DIR
    else process.env.DSH_WORKTREE_MANAGER_STATE_DIR = previousStateDir
    await rm(tempRoot, { recursive: true, force: true })
  })

  it('awaits the lease before serial agent/created dispatch resolves and releases it on disposal', async () => {
    const agent = { id: 'session-appended', session: { id: 'session-appended' } }
    await ctx.serial('agent/created', { agent, source: 'create' } as never)
    const probe = new LeaseCoordinator(stateRoot)
    expect(await probe.holders(worktree)).toEqual([{ sessionId: 'session-appended' }])
    await fiber.dispose()
    expect(await probe.holders(worktree)).toEqual([])
  })

  it('rejects agent/created when its worktree lease cannot be acquired', async () => {
    const probe = new LeaseCoordinator(stateRoot)
    const blocker = await probe.acquireHolder(worktree, 'session-blocked')
    try {
      const agent = { id: 'session-blocked', session: { id: 'session-blocked' } }
      await expect(ctx.serial('agent/created', { agent, source: 'create' } as never))
        .rejects.toMatchObject({ code: 'worktree-manager/lease-busy' })
    } finally {
      await blocker.release()
    }
  })

  it('lists all workspaces by default through the agent tool without requiring a calling agent', async () => {
    const tool = tools.get('list_worktrees')
    expect(tool).toBeDefined()
    const snapshot = await tool!.execute({}, { signal: new AbortController().signal }) as {
      workspaceId: string | null
      workspaceTitle: string
      workspaces: { id: string }[]
      worktrees: { path: string }[]
    }
    expect(snapshot.workspaceId).toBeNull()
    expect(snapshot.workspaceTitle).toBe('All workspaces')
    expect(snapshot.workspaces.map(workspace => workspace.id)).toEqual(['ws-1'])
    expect(snapshot.worktrees.map(row => row.path)).toEqual([worktree])
  })

  it('exposes reservations and logical parent updates through the service API and agent tool', async () => {
    const service = ctx.get('worktreeManager') as WorktreeManagerService
    const canonicalRepo = await canonical(repoRoot)
    const placement = await service.place({
      path: worktree,
      owner: 'dispatch-1',
      label: 'Worker: feature',
      sessionId: 'worker-1',
      ttlMs: 60_000,
      parentPath: repoRoot,
    })
    const reservation = placement.reservation
    expect(reservation).toMatchObject({ path: worktree, owner: 'dispatch-1', sessionId: 'worker-1' })
    expect(placement.meta.parentPath).toBe(canonicalRepo)
    const withReservation = await service.list({ fresh: true })
    expect(withReservation.worktrees.find(row => row.path === worktree)?.reservation).toEqual(reservation)
    expect(withReservation.worktrees.find(row => row.path === worktree)?.meta.parentPath).toBe(canonicalRepo)

    const metaTool = tools.get('set_worktree_meta')
    expect(metaTool).toBeDefined()
    const updated = await metaTool!.execute({
      path: worktree,
      status: 'in_progress',
      parentPath: repoRoot,
    }, { signal: new AbortController().signal }) as { ok: boolean; meta: { status?: string; parentPath?: string } }
    expect(updated).toMatchObject({ ok: true, meta: { status: 'in_progress', parentPath: canonicalRepo } })
    const annotated = await service.list({ fresh: true })
    const annotatedRow = annotated.worktrees.find(row => row.path === worktree)
    expect(annotatedRow?.meta.parentPath).toBe(canonicalRepo)
    expect(annotatedRow?.meta.status).toBe('in_progress')

    const cleared = await metaTool!.execute({
      path: worktree,
      clearParent: true,
    }, { signal: new AbortController().signal }) as { ok: boolean; meta: { status?: string; parentPath?: string } }
    expect(cleared.ok).toBe(true)
    expect(cleared.meta.parentPath).toBeUndefined()
    expect(cleared.meta.status).toBe('in_progress')

    await expect(service.releaseReservation({ path: worktree, id: reservation.id, owner: 'dispatch-1' }))
      .resolves.toEqual({ released: true })
    const released = await service.list({ fresh: true })
    expect(released.worktrees.find(row => row.path === worktree)?.reservation).toBeNull()
  })

  it('publishes Agent-tool metadata changes and removal through the service inventory refresh', async () => {
    const service = ctx.get('worktreeManager') as WorktreeManagerService
    const internals = service as unknown as {
      inventoryListeners: Set<(payload: { generatedAt: number }) => void>
      watcher: { invalidateAndRefresh(): void }
    }
    const events: number[] = []
    const listener = (payload: { generatedAt: number }): void => { events.push(payload.generatedAt) }
    internals.inventoryListeners.add(listener)
    try {
      const updated = await tools.get('set_worktree_meta')!.execute({
        path: worktree,
        status: 'review',
        note: 'from agent',
      }, { signal: new AbortController().signal }) as { ok: boolean; meta: { status?: string; note: string } }
      expect(updated).toMatchObject({ ok: true, meta: { status: 'review', note: 'from agent' } })
      for (let attempt = 0; attempt < 60 && events.length === 0; attempt += 1) await sleep(50)
      expect(events.length).toBeGreaterThan(0)
      const row = (await service.list({ fresh: true })).worktrees.find(candidate => candidate.path === worktree)
      expect(row?.meta).toMatchObject({ status: 'review', note: 'from agent' })
    } finally {
      internals.inventoryListeners.delete(listener)
    }

    let invalidations = 0
    const original = internals.watcher.invalidateAndRefresh.bind(internals.watcher)
    internals.watcher.invalidateAndRefresh = () => {
      invalidations += 1
      original()
    }
    ctx.provide('approval', { request: async () => 'allowed-once' })
    const removed = await tools.get('remove_worktree')!.execute({ path: worktree }, {
      signal: new AbortController().signal,
      agent: {},
    })
    expect(removed).toMatchObject({ ok: true })
    expect(invalidations).toBeGreaterThanOrEqual(1)
  })

  it('serves the all-workspaces inventory over the authenticated HTTP action', async () => {
    const service = ctx.get('worktreeManager') as WorktreeManagerService
    const request = Readable.from([Buffer.from('{}', 'utf8')]) as Readable & {
      method: string
      url: string
    }
    request.method = 'POST'
    request.url = `${HTTP_ROUTE_PREFIX}/list`
    const chunks: Buffer[] = []
    let status = 0
    let headers: Record<string, string | number> = {}
    const response = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(Buffer.from(chunk))
        callback()
      },
    }) as Writable & { writeHead(code: number, fields: Record<string, string | number>): void }
    response.writeHead = (code, fields) => {
      status = code
      headers = fields
    }
    await (service as unknown as {
      handleHttp(req: unknown, res: unknown, peer: unknown): Promise<void>
    }).handleHttp(request, response, { principal: { kind: 'owner' } })
    expect(status).toBe(200)
    expect(Number(headers['content-length'])).toBeGreaterThan(0)
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      ok: boolean
      value: { workspaceId: string | null; worktrees: { path: string }[] }
    }
    expect(payload.ok).toBe(true)
    expect(payload.value.workspaceId).toBeNull()
    expect(payload.value.worktrees.map(row => row.path)).toEqual([worktree])
  })

  it('streams inventory events over the authenticated same-origin SSE route', async () => {
    const service = ctx.get('worktreeManager') as WorktreeManagerService
    const request = new Readable({ read() {} }) as Readable & { method: string; url: string }
    request.method = 'GET'
    request.url = `${HTTP_ROUTE_PREFIX}/events`
    const chunks: Buffer[] = []
    let status = 0
    let headers: Record<string, string | number> = {}
    const response = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(Buffer.from(chunk))
        callback()
      },
    }) as Writable & {
      writeHead(code: number, fields: Record<string, string | number>): void
      flushHeaders(): void
    }
    response.writeHead = (code, fields) => {
      status = code
      headers = fields
    }
    response.flushHeaders = () => {}
    await (service as unknown as {
      handleHttp(req: unknown, res: unknown, peer: unknown): Promise<void>
    }).handleHttp(request, response, { principal: { kind: 'owner' } })
    expect(status).toBe(200)
    expect(String(headers['content-type'])).toContain('text/event-stream')
    expect(Buffer.concat(chunks).toString()).toContain(': connected')
    ;(service as unknown as { broadcastInventory(snapshot: { generatedAt: number }): void })
      .broadcastInventory({ generatedAt: 12345 })
    expect(Buffer.concat(chunks).toString()).toContain('event: inventory\ndata: {"generatedAt":12345}')
    request.emit('close')
    expect((service as unknown as { eventResponses: Set<unknown> }).eventResponses.size).toBe(0)
  })
})
