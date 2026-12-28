/**
 * Host worktree manager: a Cordis Service with a stable in-process API, four
 * agent tools and an authenticated same-origin HTTP route for the browser UI.
 * The route and the tools call the same core operations.
 */

import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Service } from '@deepseek-ai/cordis'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { WorktreeLeaseAccess } from './access.ts'
import type { AccessLogger, FsLike, LeaseAgent, WorkingDirectoryLike } from './access.ts'
import { WorktreeManagerCore } from './core.ts'
import type { SessionProjectionsLike, SessionQueryLike, WorkspaceRegistryLike } from './core.ts'
import { WorktreeManagerError } from './errors.ts'
import { LeaseCoordinator } from './leases.ts'
import { MetaStore } from './meta.ts'
import { WorktreeInventoryWatcher } from './watcher.ts'
import type {
  SessionWorktreeMatch,
  SessionWorktreeRequest,
  WorktreeListRequest,
  WorktreeListSnapshot,
  WorktreeMeta,
  WorktreeMetaRequest,
  WorktreePlacement,
  WorktreePlacementRequest,
  WorktreeReleaseRequest,
  WorktreeReleaseResult,
  WorktreeRemoveRequest,
  WorktreeRemoveResult,
  WorktreeReservation,
  WorktreeReserveRequest,
  WorktreeRow,
  WorktreeStatus,
} from './types.ts'

/** Authenticated same-origin route prefix used by the Client half. */
export const HTTP_ROUTE_PREFIX = '/plugins/monozx-worktree-manager/api'

interface HostTools {
  register(tool: unknown): () => void
}

interface HostApproval {
  request(request: {
    readonly agent: unknown
    readonly toolName: string
    readonly signal: AbortSignal
    readonly reason?: string
  }): Promise<string>
}

interface HostWebServer {
  register(route: {
    readonly kind: 'prefix'
    readonly path: string
    readonly auth: 'required'
    readonly handler: (
      req: IncomingMessage,
      res: ServerResponse,
      peer?: { readonly principal?: { readonly kind?: string } },
    ) => void | Promise<void>
  }): () => void
}

interface HostContext {
  readonly workingDirectory: WorkingDirectoryLike
  readonly fs: FsLike
  readonly workspaceRegistry: WorkspaceRegistryLike
  readonly sessionQuery: SessionQueryLike
  readonly tools: HostTools
  readonly logger?: AccessLogger
  get(name: string): unknown
  on(event: string, listener: (...args: never[]) => unknown): () => void
  effect(register: () => (() => void | Promise<void>) | void, label?: string): () => void
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Stable Host worktree management API while this bundle is active. */
    worktreeManager: WorktreeManagerService
  }
}

/**
 * Worktree manager Host service. Other plugins may call its methods directly;
 * agent tools and the browser route both delegate to the same implementation.
 */
export class WorktreeManagerService extends Service {
  static inject = ['tools', 'workspaceRegistry', 'sessionQuery', 'workingDirectory', 'fs']

  private readonly host: HostContext
  private readonly leases: LeaseCoordinator
  private readonly meta: MetaStore
  private readonly core: WorktreeManagerCore
  private readonly access: WorktreeLeaseAccess
  private readonly watcher: WorktreeInventoryWatcher
  private readonly inventoryListeners = new Set<(payload: { readonly generatedAt: number }) => void>()
  private readonly eventResponses = new Set<ServerResponse>()
  private readonly shutdown = new AbortController()
  private warmup: Promise<void> | undefined

  constructor(ctx: Context) {
    super(ctx, 'worktreeManager')
    this.host = ctx as unknown as HostContext
    const stateDirectory = defaultStateDirectory()
    this.leases = new LeaseCoordinator(stateDirectory)
    this.meta = new MetaStore(join(stateDirectory, 'meta'))
    this.core = new WorktreeManagerCore({
      registry: this.host.workspaceRegistry,
      sessionQuery: this.host.sessionQuery,
      sessionProjections: () => this.host.get('sessionProjections') as SessionProjectionsLike | undefined,
      leases: this.leases,
      meta: this.meta,
      ...this.host.logger === undefined ? {} : { logger: this.host.logger },
    })
    this.watcher = new WorktreeInventoryWatcher({
      invalidate: () => this.core.invalidateInventory(),
      refresh: () => this.list({ fresh: true }),
      onRefreshed: value => {
        this.broadcastInventory(value as WorktreeListSnapshot)
      },
      ...this.host.logger === undefined ? {} : {
        onError: (error: unknown) => this.host.logger?.warn(`worktree-manager: inventory watcher failed: ${String(error)}`),
      },
    })
    this.access = new WorktreeLeaseAccess(
      this.leases,
      this.host.workingDirectory,
      this.host.fs,
      this.host.logger,
      () => {
        this.core.invalidateInventory()
        this.watcher.invalidateAndRefresh()
      },
    )
  }

  protected async [Service.init](): Promise<void> {
    this.host.effect(() => this.host.tools.register(this.listWorktreesTool()), 'worktree-manager: list_worktrees tool')
    this.host.effect(() => this.host.tools.register(this.getWorktreeTool()), 'worktree-manager: get_worktree tool')
    this.host.effect(() => this.host.tools.register(this.setWorktreeMetaTool()), 'worktree-manager: set_worktree_meta tool')
    this.host.effect(() => this.host.tools.register(this.removeWorktreeTool()), 'worktree-manager: remove_worktree tool')

    this.host.effect(() => this.host.on('working-directory/access', (request: never, next: never) =>
      this.access.access(request as Parameters<WorktreeLeaseAccess['access']>[0], next as () => Promise<string>)),
    'worktree-manager: working-directory lease gate')

    this.host.effect(() => this.host.on('agent/created', async (payload: never) => {
      const agent = (payload as { agent?: LeaseAgent }).agent
      if (agent === undefined) return
      try {
        await this.access.attach(agent)
      } catch (error) {
        this.host.logger?.warn(`worktree-manager: could not attach lease for ${agent.session.id}: ${String(error)}`)
        throw error
      }
    }), 'worktree-manager: attach lease for new agents')

    this.host.effect(() => this.host.on('agent/disposed', (payload: never) => {
      const agent = (payload as { agent?: LeaseAgent }).agent
      if (agent === undefined) return
      return this.access.release(agent.session.id).catch(error => {
        this.host.logger?.warn(`worktree-manager: could not release lease for ${agent.session.id}: ${String(error)}`)
      })
    }), 'worktree-manager: release lease on agent disposal')

    this.host.effect(() => async () => {
      this.shutdown.abort()
      for (const response of this.eventResponses) response.end()
      this.eventResponses.clear()
      this.inventoryListeners.clear()
      await this.watcher.close()
      await this.access.dispose()
      await Promise.allSettled([this.warmup])
    }, 'worktree-manager: release all leases')

    const webServer = this.host.get('webServer') as HostWebServer | undefined
    if (webServer !== undefined) {
      this.host.effect(() => webServer.register({
        kind: 'prefix',
        path: HTTP_ROUTE_PREFIX,
        auth: 'required',
        handler: (req, res, peer) => this.handleHttp(req, res, peer),
      }), 'worktree-manager: authenticated HTTP API')
    }

    const agents = this.host.get('agents') as { list?: () => readonly LeaseAgent[] } | undefined
    for (const agent of agents?.list?.() ?? []) {
      try {
        await this.access.attach(agent)
      } catch (error) {
        this.host.logger?.warn(`worktree-manager: could not attach lease for ${agent.session.id}: ${String(error)}`)
        throw error
      }
    }
    // Warm the all-workspaces inventory once so the panel can read the cached
    // snapshot immediately after startup or a plugin reload.
    this.warmup = this.list({}, this.shutdown.signal).then(() => {}, error => {
      if (!this.shutdown.signal.aborted) {
        this.host.logger?.warn(`worktree-manager: inventory warm-up failed: ${String(error)}`)
      }
    })
  }

  /** List worktrees across all workspaces (or one optional workspace), with risk, holders, sessions and metadata. */
  async list(request: WorktreeListRequest = {}, signal?: AbortSignal): Promise<WorktreeListSnapshot> {
    const snapshot = await this.core.list(request, signal)
    void this.watcher.sync({
      repos: snapshot.repos.map(repo => repo.root),
      worktrees: snapshot.worktrees.map(row => row.path),
    })
    return snapshot
  }

  /** Update a worktree's status and/or single-line note. */
  async updateMeta(request: WorktreeMetaRequest, signal?: AbortSignal): Promise<WorktreeMeta> {
    signal?.throwIfAborted()
    const meta = await this.core.updateMeta(request)
    this.watcher.invalidateAndRefresh()
    return meta
  }

  /**
   * Reserve an idle, unreserved worktree for a Session that will enter later.
   * Placement for new worktrees and the actual directory entry stay with the
   * DSH worktree runtime; this call is the dispatch-facing claim.
   */
  async reserve(request: WorktreeReserveRequest, signal?: AbortSignal): Promise<WorktreeReservation> {
    signal?.throwIfAborted()
    const reservation = await this.core.reserve(request, signal)
    this.watcher.invalidateAndRefresh()
    return reservation
  }

  /** Release a reservation by id and owner; repeating a successful release returns `released: false`. */
  async releaseReservation(request: WorktreeReleaseRequest, signal?: AbortSignal): Promise<WorktreeReleaseResult> {
    signal?.throwIfAborted()
    const result = await this.core.releaseReservation(request, signal)
    if (result.released) this.watcher.invalidateAndRefresh()
    return result
  }

  /**
   * Place an existing idle worktree for a Session that will enter later: hold
   * it with a reservation and optionally record its logical parent. Creating a
   * new worktree and the directory entry itself stay with the DSH runtime.
   */
  async place(request: WorktreePlacementRequest, signal?: AbortSignal): Promise<WorktreePlacement> {
    signal?.throwIfAborted()
    const placement = await this.core.place(request, signal)
    this.watcher.invalidateAndRefresh()
    return placement
  }

  /** Remove one worktree directory or missing registration, keeping its branch. */
  async remove(request: WorktreeRemoveRequest, signal?: AbortSignal): Promise<WorktreeRemoveResult> {
    const result = await this.core.remove(request, signal)
    this.watcher.invalidateAndRefresh()
    return result
  }

  /** Read the worktree summary for one Session's current working directory. */
  async sessionWorktree(request: SessionWorktreeRequest, signal?: AbortSignal): Promise<SessionWorktreeMatch | null> {
    return this.core.locateSession(request, signal)
  }

  private async handleHttp(
    req: IncomingMessage,
    res: ServerResponse,
    peer?: { readonly principal?: { readonly kind?: string } },
  ): Promise<void> {
    try {
      // This is a host-owner operation surface: a paired non-owner viewer may
      // read its own UI through DSH Remotes but must not mutate local worktrees
      // or their metadata through this plugin route.
      if (peer?.principal?.kind !== 'owner') {
        respondJson(res, 403, { ok: false, error: { code: 'forbidden', message: 'worktree manager requires the host owner' } })
        return
      }
      const url = new URL(req.url ?? '/', 'http://worktree-manager.invalid')
      const action = url.pathname.slice(HTTP_ROUTE_PREFIX.length).replace(/^\/+/u, '')
      if (req.method === 'GET' && action === 'events') {
        this.handleEvents(req, res)
        return
      }
      if (req.method !== 'POST') {
        respondJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'POST is required (GET is available for events)' } })
        return
      }
      const body = await readJsonObject(req)
      const controller = new AbortController()
      res.on('close', () => {
        if (!res.writableEnded) controller.abort()
      })
      const timeout = AbortSignal.timeout(action === 'remove' ? 90_000 : 30_000)
      const signal = AbortSignal.any([controller.signal, timeout])
      let value: unknown
      switch (action) {
        case 'list': {
          const workspaceId = optionalString(body.workspaceId, 'workspaceId')
          value = await this.list({
            ...workspaceId === undefined ? {} : { workspaceId },
            ...body.fresh === true ? { fresh: true } : {},
          }, signal)
          break
        }
        case 'meta': {
          const status = body.status === undefined || body.status === null
            ? body.status
            : requiredStatus(body.status)
          const parentPath = body.parentPath === undefined || body.parentPath === null
            ? body.parentPath
            : requiredString(body.parentPath, 'parentPath')
          const note = optionalString(body.note, 'note')
          value = await this.updateMeta({
            path: requiredString(body.path, 'path'),
            ...status === undefined ? {} : { status },
            ...parentPath === undefined ? {} : { parentPath },
            ...note === undefined ? {} : { note },
          }, signal)
          break
        }
        case 'remove': {
          value = await this.remove({
            path: requiredString(body.path, 'path'),
            repositoryRoot: requiredString(body.repositoryRoot, 'repositoryRoot'),
            ...body.confirmDirty === true ? { confirmDirty: true } : {},
          }, signal)
          break
        }
        case 'session': {
          value = await this.sessionWorktree({
            sessionId: requiredString(body.sessionId, 'sessionId'),
          }, signal)
          break
        }
        default:
          respondJson(res, 404, { ok: false, error: { code: 'not-found', message: `unknown worktree-manager API action: ${action}` } })
          return
      }
      respondJson(res, 200, { ok: true, value })
    } catch (error: unknown) {
      if (error instanceof WorktreeManagerError) {
        respondJson(res, 200, {
          ok: false,
          error: { code: error.code, message: error.message, details: error.details },
        })
        return
      }
      if (error instanceof TypeError || error instanceof SyntaxError) {
        respondJson(res, 400, { ok: false, error: { code: 'invalid-argument', message: error.message } })
        return
      }
      this.host.logger?.warn(`worktree-manager: HTTP API request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
      respondJson(res, 500, {
        ok: false,
        error: { code: 'internal', message: error instanceof Error ? error.message : String(error) },
      })
    }
  }

  private handleEvents(req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-store',
      'connection': 'keep-alive',
      'x-accel-buffering': 'no',
    })
    res.flushHeaders?.()
    res.write(': connected\n\n')
    this.eventResponses.add(res)
    const listener = (payload: { readonly generatedAt: number }): void => {
      if (res.writableEnded || res.destroyed) return
      try {
        res.write(`event: inventory\ndata: ${JSON.stringify(payload)}\n\n`)
      } catch {
        // The close handler removes a disconnected response.
      }
    }
    this.inventoryListeners.add(listener)
    const heartbeat = setInterval(() => {
      if (res.writableEnded || res.destroyed) return
      try {
        res.write(': ping\n\n')
      } catch {
        // The close handler removes a disconnected response.
      }
    }, 25_000)
    heartbeat.unref()
    let cleaned = false
    const cleanup = (): void => {
      if (cleaned) return
      cleaned = true
      clearInterval(heartbeat)
      this.inventoryListeners.delete(listener)
      this.eventResponses.delete(res)
      req.off('close', cleanup)
      res.off('close', cleanup)
    }
    req.once('close', cleanup)
    res.once('close', cleanup)
  }

  private broadcastInventory(snapshot: WorktreeListSnapshot): void {
    const payload = { generatedAt: snapshot.generatedAt }
    for (const listener of this.inventoryListeners) listener(payload)
  }

  private listWorktreesTool(): unknown {
    const self = this
    return defineTool({
      name: 'list_worktrees',
      description: 'List linked Git worktrees across all configured workspaces (or one optional workspace) with branch, uncommitted-change risk, live occupancy, associated sessions and user metadata. Results are grouped by repository. This does not create, enter or remove worktrees.',
      parameters: {
        workspaceId: { type: 'string', description: 'Optional workspace id filter; omitted lists worktrees from every configured workspace.' },
      },
      output: jsonOutput(),
      isConcurrencySafe: () => true,
      async execute(args, exec) {
        try {
          return asJson(await self.list(
            args.workspaceId === undefined ? {} : { workspaceId: args.workspaceId },
            exec.signal,
          ))
        } catch (error: unknown) {
          return failureResult(error)
        }
      },
    })
  }

  private getWorktreeTool(): unknown {
    const self = this
    return defineTool({
      name: 'get_worktree',
      description: 'Read one linked Git worktree row by its canonical path, including uncommitted changes, live occupancy, associated sessions and metadata.',
      parameters: {
        path: { type: 'string', required: true, description: 'Canonical worktree directory to inspect.' },
        workspaceId: { type: 'string', description: 'Optional workspace id; omitted searches all configured workspaces.' },
      },
      output: jsonOutput(),
      isConcurrencySafe: () => true,
      async execute(args, exec) {
        try {
          const row = await self.core.findWorktree(
            args.path,
            args.workspaceId === undefined ? {} : { workspaceId: args.workspaceId },
            exec.signal,
          )
          return asJson({ worktree: row })
        } catch (error: unknown) {
          return failureResult(error)
        }
      },
    })
  }

  private setWorktreeMetaTool(): unknown {
    const self = this
    return defineTool({
      name: 'set_worktree_meta',
      description: 'Set or clear the lightweight status, logical parent worktree and single-line note of a linked Git worktree. The parent is ownership metadata, independent of the Git base branch. This writes only manager metadata, never Git state.',
      parameters: {
        path: { type: 'string', required: true, description: 'Canonical worktree directory.' },
        status: { type: 'string', enum: ['todo', 'in_progress', 'review', 'done'], description: 'Lifecycle label to set.' },
        clearStatus: { type: 'boolean', description: 'Clear the status label instead of setting one.' },
        parentPath: { type: 'string', description: 'Canonical directory of the logical parent (a linked worktree or checkout), independent of the Git base.' },
        clearParent: { type: 'boolean', description: 'Clear the logical parent instead of setting one.' },
        note: { type: 'string', description: 'New single-line note; an empty string clears it.' },
      },
      output: jsonOutput(),
      async execute(args, exec) {
        try {
          if (args.clearStatus === true && args.status !== undefined) {
            return failureResult(new WorktreeManagerError('worktree-manager/invalid-argument', 'status and clearStatus cannot be combined', {
              message: 'status and clearStatus cannot be combined',
            }))
          }
          if (args.clearParent === true && args.parentPath !== undefined) {
            return failureResult(new WorktreeManagerError('worktree-manager/invalid-argument', 'parentPath and clearParent cannot be combined', {
              message: 'parentPath and clearParent cannot be combined',
            }))
          }
          const request: WorktreeMetaRequest = {
            path: args.path,
            ...args.clearStatus === true ? { status: null } : args.status === undefined ? {} : { status: args.status as WorktreeStatus },
            ...args.clearParent === true ? { parentPath: null } : args.parentPath === undefined ? {} : { parentPath: args.parentPath },
            ...args.note === undefined ? {} : { note: args.note },
          }
          return asJson({ ok: true, meta: await self.updateMeta(request, exec.signal) })
        } catch (error: unknown) {
          return failureResult(error)
        }
      },
    })
  }

  private removeWorktreeTool(): unknown {
    const self = this
    return defineTool({
      name: 'remove_worktree',
      description: 'Remove a linked Git worktree checkout or clean its missing registration after an explicit approval and safety checks. Branches and commits are always kept. Fails while a live session holds the worktree; dirty worktrees require confirmDirty=true.',
      parameters: {
        path: { type: 'string', required: true, description: 'Canonical worktree directory to remove.' },
        confirmDirty: { type: 'boolean', description: 'Explicitly confirm that uncommitted changes may be lost.' },
        workspaceId: { type: 'string', description: 'Optional workspace id used to locate the row.' },
      },
      output: jsonOutput(),
      async execute(args, exec) {
        if (exec.agent === undefined) throw new Error('remove_worktree requires a calling agent')
        try {
          const row = await self.core.findWorktree(
            args.path,
            args.workspaceId === undefined ? {} : { workspaceId: args.workspaceId },
            exec.signal,
          )
          if (row === null) {
            return failureResult(new WorktreeManagerError('worktree-manager/not-found', `worktree not found: ${args.path}`, { path: args.path }))
          }
          const precheck = removalPrecheck(row, args.confirmDirty === true)
          if (precheck !== null) return failureResult(precheck)
          const approval = self.host.get('approval') as HostApproval | undefined
          if (approval === undefined) {
            return asJson({
              ok: false,
              error: { code: 'approval-unavailable', message: 'remove_worktree requires an approval channel' },
            })
          }
          const outcome = await approval.request({
            agent: exec.agent,
            toolName: 'remove_worktree',
            signal: exec.signal,
            reason: row.dirty === null || row.dirty.files === 0
              ? `Remove worktree ${row.branch ?? row.path}? Its branch and commits will be kept.`
              : `Remove worktree ${row.branch ?? row.path} and discard ${row.dirty.files} uncommitted changed file(s)? Its branch and commits will be kept.`,
          })
          if (outcome !== 'allowed-once') {
            return asJson({
              ok: false,
              error: { code: 'approval-denied', message: `user did not allow remove_worktree (${outcome})` },
            })
          }
          const result = await self.remove({
            path: row.path,
            repositoryRoot: row.repositoryRoot,
            ...args.confirmDirty === true ? { confirmDirty: true } : {},
          }, exec.signal)
          return asJson({ ok: true, result })
        } catch (error: unknown) {
          return failureResult(error)
        }
      },
    })
  }
}

/** Default local state directory: under the DSH home when known, otherwise `~/.dsh`. */
export function defaultStateDirectory(): string {
  const override = process.env.DSH_WORKTREE_MANAGER_STATE_DIR
  if (override !== undefined && override.length > 0) return override
  const profileDir = process.env.DSH_PROFILE_DIR
  const home = process.env.DSH_HOME
    ?? (profileDir !== undefined && profileDir.length > 0 ? dirname(dirname(profileDir)) : undefined)
    ?? join(homedir(), '.dsh')
  return join(home, 'worktree-manager')
}

function removalPrecheck(row: WorktreeRow, confirmDirty: boolean): WorktreeManagerError | null {
  if (row.locked) {
    return new WorktreeManagerError('worktree-manager/locked', `worktree is locked in Git; unlock it before removal: ${row.path}`, {
      path: row.path,
    })
  }
  if (row.holders.length > 0) {
    return new WorktreeManagerError('worktree-manager/occupied', `worktree is in use by ${row.holders.length} session(s)`, {
      path: row.path,
      holders: row.holders,
    })
  }
  if (row.dirty !== null && row.dirty.files > 0 && !confirmDirty) {
    return new WorktreeManagerError('worktree-manager/dirty', `worktree has ${row.dirty.files} uncommitted changed file(s)`, {
      path: row.path,
      dirty: row.dirty,
    })
  }
  return null
}

function failureResult(error: unknown): any {
  if (error instanceof WorktreeManagerError) {
    return asJson({
      ok: false,
      error: { code: error.code, message: error.message, details: error.details },
    })
  }
  return asJson({
    ok: false,
    error: { code: 'internal', message: error instanceof Error ? error.message : String(error) },
  })
}

function asJson(value: unknown): any {
  return value
}

function jsonOutput() {
  return {
    schema: { type: 'json' as const },
    render: (_args: unknown, value: unknown) => [{
      type: 'text' as const,
      text: JSON.stringify(value),
    }],
  }
}

async function readJsonObject(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
    bytes += buffer.length
    if (bytes > 1024 * 1024) throw new TypeError('request body exceeds 1 MiB')
    chunks.push(buffer)
  }
  if (bytes === 0) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TypeError('request body must be a JSON object')
  }
  return parsed as Record<string, unknown>
}

function requiredString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(`${name} must be a non-empty string`)
  return value
}

function optionalString(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  return value
}

function requiredStatus(value: unknown): WorktreeStatus {
  if (value === 'todo' || value === 'in_progress' || value === 'review' || value === 'done') return value
  throw new TypeError(`unsupported worktree status: ${String(value)}`)
}

function respondJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent) {
    res.destroy()
    return
  }
  const text = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  })
  res.end(text)
}

export default WorktreeManagerService
