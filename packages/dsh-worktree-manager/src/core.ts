/**
 * Core worktree manager operations independent of Cordis and Typert. The Host
 * service wires real DSH services into this core; tests exercise it with real
 * Git repositories and real filesystem locks.
 *
 * @upstream-gap worktree-cross-session-inventory
 * @upstream-gap worktree-placement-reservation
 */

import { stat } from 'node:fs/promises'
import { basename, isAbsolute, relative, resolve, sep } from 'node:path'
import { WorktreeManagerError } from './errors.ts'
import {
  canonicalPath,
  discoverRepositories,
  inspectWorktree,
  listGitWorktrees,
  readDirtyStats,
  removeGitWorktree,
} from './git.ts'
import type { GitWorktreeEntry } from './git.ts'
import type { LeaseCoordinator } from './leases.ts'
import type { MetaStore } from './meta.ts'
import type {
  RepoFailure,
  RepoSummary,
  SessionWorktreeMatch,
  SessionWorktreeRequest,
  WorktreeDirtyStats,
  WorktreeHolder,
  WorktreeListRequest,
  WorktreeListSnapshot,
  WorktreeMeta,
  WorktreeMetaRequest,
  WorktreePlacement,
  WorktreePlacementRequest,
  WorktreeRemoveRequest,
  WorktreeRemoveResult,
  WorktreeReleaseRequest,
  WorktreeReleaseResult,
  WorktreeReservation,
  WorktreeReserveRequest,
  WorktreeRow,
  WorktreeSessionRef,
  WorkspaceSummary,
} from './types.ts'

/** Minimal shape of a DSH Workspace read by the manager. */
export interface WorkspaceLike {
  readonly id: string
  readonly title: string
  readonly defaultEnvironmentId: string
  readonly sessionIds?: readonly string[]
}

/** Minimal DSH workspace registry surface. */
export interface WorkspaceRegistryLike {
  list(): WorkspaceLike[]
  resolveBySession?(sessionId: string): WorkspaceLike | undefined
  environments: {
    require(id: string): { readonly resources: readonly { readonly kind: string; readonly path: string }[] }
  }
}

/** Minimal Session list record. */
interface SessionRecordLike {
  readonly header: { readonly id: string; readonly cwd?: string; readonly createdAt?: number }
  readonly live: boolean
}

/** Minimal observation lease; the real object implements `[Symbol.dispose]`. */
interface SessionObservationLike {
  readonly data: {
    getState(key: string): { readonly value?: unknown } | undefined
  }
  dispose?(): void
  [key: symbol]: unknown
}

interface TitleObservationResultLike {
  readonly sessionId: string
  readonly status: 'fulfilled' | 'rejected'
  readonly value?: { readonly title?: { readonly title?: string } }
}

/** Minimal DSH session query surface used by the manager. */
export interface SessionQueryLike {
  listSessions(signal?: AbortSignal): Promise<SessionRecordLike[]>
  observeSession(
    sessionId: string,
    options?: { readonly signal?: AbortSignal; readonly projectionMode?: 'all' | 'none' },
  ): Promise<SessionObservationLike>
  readTitleSnapshots(sessionIds: readonly string[], signal?: AbortSignal): Promise<TitleObservationResultLike[]>
}

/** Optional logger accepted by the core. */
export interface CoreLogger {
  warn(message: string): void
}

/** Minimal cached Session projections surface used to locate cold Sessions cheaply. */
export interface SessionProjectionsLike {
  getProjectionsFromCache(
    header: SessionRecordLike['header'],
    keys?: readonly string[],
    options?: { readonly acceptLowerFormatVersion?: boolean },
  ): { readonly values?: Readonly<Record<string, unknown>> } | undefined
}

/** Dependencies of the worktree manager core. */
export interface WorktreeCoreDependencies {
  readonly registry: WorkspaceRegistryLike
  readonly sessionQuery: SessionQueryLike
  /** Optional provider of zero-I/O persisted projection reads for cold Sessions. */
  readonly sessionProjections?: () => SessionProjectionsLike | undefined
  readonly leases: LeaseCoordinator
  readonly meta: MetaStore
  readonly logger?: CoreLogger
}

interface BuiltWorkspace {
  readonly snapshot: Omit<WorktreeListSnapshot, 'workspaceId' | 'workspaceTitle' | 'workspaces' | 'generatedAt'>
  readonly rows: WorktreeRow[]
}

interface PendingWorktree {
  readonly index: number
  readonly entry: GitWorktreeEntry
  readonly repositoryRoot: string
  readonly repositoryName: string
  readonly baseBranch: string | null
}

/**
 * Inventory, metadata, session lookup and guarded removal.
 */
export class WorktreeManagerCore {
  private readonly snapshotCache = new Map<string, { readonly value: WorktreeListSnapshot; readonly epoch: number }>()
  private readonly snapshotInflight = new Map<string, Promise<WorktreeListSnapshot>>()
  private snapshotEpoch = 0

  constructor(private readonly deps: WorktreeCoreDependencies) {}

  /** Resolve the workspace a Session belongs to, when the registry has it. */
  workspaceForSession(sessionId: string): WorkspaceLike | undefined {
    const direct = this.deps.registry.resolveBySession?.(sessionId)
    if (direct !== undefined) return direct
    return this.deps.registry.list().find(workspace => workspace.sessionIds?.includes(sessionId) === true)
  }

  /** List worktrees across every configured workspace, optionally filtered to one workspace. */
  async list(request: WorktreeListRequest = {}, signal?: AbortSignal): Promise<WorktreeListSnapshot> {
    const key = request.workspaceId ?? '*'
    if (request.fresh !== true) {
      const cached = this.snapshotCache.get(key)
      // Watcher invalidation handles normal updates; this TTL is the fallback
      // rescan interval for missed events (Orca uses a similar multi-minute cap).
      if (cached !== undefined && cached.epoch === this.snapshotEpoch && Date.now() - cached.value.generatedAt < 240_000) {
        return this.withoutExpiredReservations(cached.value)
      }
      const existing = this.snapshotInflight.get(key)
      if (existing !== undefined) return existing.then(value => this.withoutExpiredReservations(value))
    }
    const epoch = this.snapshotEpoch
    let run: Promise<WorktreeListSnapshot>
    run = this.buildList(request, signal).then(value => {
      if (epoch === this.snapshotEpoch && this.snapshotInflight.get(key) === run) {
        this.snapshotCache.set(key, { value, epoch })
      }
      return value
    }).finally(() => {
      if (this.snapshotInflight.get(key) === run) this.snapshotInflight.delete(key)
    })
    this.snapshotInflight.set(key, run)
    return run.then(value => this.withoutExpiredReservations(value))
  }

  private async buildList(request: WorktreeListRequest, signal?: AbortSignal): Promise<WorktreeListSnapshot> {
    const workspaces = this.deps.registry.list()
    let selected: readonly WorkspaceLike[]
    if (request.workspaceId === undefined) {
      selected = workspaces
    } else {
      const workspace = workspaces.find(candidate => candidate.id === request.workspaceId)
      if (workspace === undefined) {
        throw new WorktreeManagerError('worktree-manager/workspace-not-found', `workspace not found: ${request.workspaceId}`, {
          workspaceId: request.workspaceId,
        })
      }
      selected = [workspace]
    }
    const repos = new Map<string, RepoSummary>()
    const rows = new Map<string, WorktreeRow>()
    const failures = new Map<string, RepoFailure>()
    const builtByIndex: (BuiltWorkspace | undefined)[] = []
    await mapLimit(selected.map((_, index) => index), 4, async index => {
      const workspace = selected[index] as WorkspaceLike
      signal?.throwIfAborted()
      builtByIndex[index] = await this.buildWorkspace(workspace, signal, false)
    })
    for (const built of builtByIndex) {
      if (built === undefined) continue
      for (const repo of built.snapshot.repos) if (!repos.has(repo.root)) repos.set(repo.root, repo)
      for (const row of built.rows) if (!rows.has(row.path)) rows.set(row.path, row)
      for (const failure of built.snapshot.failedRepos) if (!failures.has(failure.root)) failures.set(failure.root, failure)
    }
    if (rows.size > 0) await this.attachSessions([...rows.values()], [...repos.values()], signal)
    const filtered = request.workspaceId === undefined ? undefined : selected[0]
    return {
      workspaceId: filtered?.id ?? null,
      workspaceTitle: filtered?.title ?? 'All workspaces',
      workspaces: workspaces.map(toWorkspaceSummary),
      repos: [...repos.values()],
      worktrees: [...rows.values()],
      failedRepos: [...failures.values()],
      generatedAt: Date.now(),
    }
  }

  /** Find one row by path, optionally constrained to a workspace. */
  async findWorktree(path: string, request: WorktreeListRequest = {}, signal?: AbortSignal): Promise<WorktreeRow | null> {
    const workspaces = this.deps.registry.list()
    const selected = request.workspaceId === undefined
      ? workspaces
      : workspaces.filter(workspace => workspace.id === request.workspaceId)
    for (const workspace of selected) {
      const built = await this.buildWorkspace(workspace, signal)
      const found = built.rows.find(row => row.path === path)
      if (found !== undefined) return found
    }
    return null
  }

  /** Persist a status/note update. */
  async updateMeta(request: WorktreeMetaRequest): Promise<WorktreeMeta> {
    try {
      if (typeof request.path !== 'string' || request.path.length === 0) {
        throw new TypeError('worktree path must be a non-empty string')
      }
      const worktreePath = await canonicalPath(request.path)
      const normalized: WorktreeMetaRequest = { ...request, path: worktreePath }
      let parentPath: string | undefined
      if (request.parentPath !== undefined) {
        if (request.parentPath === null) {
          normalized.parentPath = null
        } else {
          if (typeof request.parentPath !== 'string' || request.parentPath.length === 0) {
            throw new TypeError('worktree parentPath must be a non-empty string or null')
          }
          parentPath = await canonicalPath(request.parentPath)
          normalized.parentPath = parentPath
        }
      }
      const write = async (): Promise<WorktreeMeta> => {
        const meta = await this.deps.meta.update(normalized)
        this.invalidateInventory()
        return meta
      }
      if (parentPath !== undefined) {
        // Validate and write the parent edge under one metadata transaction so
        // concurrent A→B and B→A assignments cannot both observe an acyclic
        // graph before either edge is persisted.
        return await this.deps.meta.transaction(async () => {
          await this.validateParent(worktreePath, parentPath)
          return write()
        })
      }
      return await write()
    } catch (error: unknown) {
      if (error instanceof TypeError) {
        throw new WorktreeManagerError('worktree-manager/invalid-argument', error.message, { message: error.message })
      }
      throw error
    }
  }

  /**
   * Reserve an idle, unreserved worktree for a Session that will enter later.
   * The reservation blocks removal and other Sessions' entries until it is
   * consumed by that Session's entry, released, or expired.
   */
  async reserve(request: WorktreeReserveRequest, signal?: AbortSignal): Promise<WorktreeReservation> {
    signal?.throwIfAborted()
    try {
      if (typeof request.path !== 'string' || request.path.length === 0) {
        throw new TypeError('worktree path must be a non-empty string')
      }
      const worktreePath = await canonicalPath(request.path)
      const reservation = await this.deps.leases.reserve(worktreePath, request, signal)
      this.invalidateInventory()
      return reservation
    } catch (error: unknown) {
      if (error instanceof TypeError) {
        throw new WorktreeManagerError('worktree-manager/invalid-argument', error.message, { message: error.message })
      }
      throw error
    }
  }

  /** Release a reservation by id and owner; retries after release return `released: false`. */
  async releaseReservation(request: WorktreeReleaseRequest, signal?: AbortSignal): Promise<WorktreeReleaseResult> {
    signal?.throwIfAborted()
    try {
      if (typeof request.path !== 'string' || request.path.length === 0) {
        throw new TypeError('worktree path must be a non-empty string')
      }
      const worktreePath = await canonicalPath(request.path)
      const result = await this.deps.leases.releaseReservation(worktreePath, request, signal)
      if (result.released) this.invalidateInventory()
      return result
    } catch (error: unknown) {
      if (error instanceof TypeError) {
        throw new WorktreeManagerError('worktree-manager/invalid-argument', error.message, { message: error.message })
      }
      throw error
    }
  }

  /**
   * Place an existing idle worktree for a future Session: reserve it and, when
   * requested, record its logical parent. A failed parent change rolls back a
   * reservation created by this call.
   */
  async place(request: WorktreePlacementRequest, signal?: AbortSignal): Promise<WorktreePlacement> {
    signal?.throwIfAborted()
    try {
      if (typeof request.path !== 'string' || request.path.length === 0) {
        throw new TypeError('worktree path must be a non-empty string')
      }
      const worktreePath = await canonicalPath(request.path)
      let parentPath: string | null | undefined
      if (request.parentPath === null) {
        parentPath = null
      } else if (request.parentPath !== undefined) {
        if (typeof request.parentPath !== 'string' || request.parentPath.length === 0) {
          throw new TypeError('worktree parentPath must be a non-empty string or null')
        }
        parentPath = await canonicalPath(request.parentPath)
      }
      const execute = async (): Promise<WorktreePlacement> => {
        if (typeof parentPath === 'string') await this.validateParent(worktreePath, parentPath)
        const previous = await this.deps.leases.reservation(worktreePath)
        const reservation = await this.deps.leases.reserve(worktreePath, request, signal)
        try {
          let meta: WorktreeMeta
          if (parentPath === undefined) {
            meta = await this.deps.meta.get(worktreePath)
          } else {
            meta = await this.deps.meta.update({ path: worktreePath, parentPath })
          }
          this.invalidateInventory()
          return { reservation, meta }
        } catch (error: unknown) {
          if (previous?.id !== reservation.id) {
            await this.deps.leases.releaseReservation(worktreePath, { id: reservation.id, owner: reservation.owner }).catch(() => {})
          }
          throw error
        }
      }
      if (typeof parentPath === 'string') return await this.deps.meta.transaction(execute)
      return await execute()
    } catch (error: unknown) {
      if (error instanceof TypeError) {
        throw new WorktreeManagerError('worktree-manager/invalid-argument', error.message, { message: error.message })
      }
      throw error
    }
  }

  /**
   * Remove one linked worktree after taking the exclusive gate and rechecking
   * live holders and uncommitted changes. The branch always stays.
   */
  async remove(request: WorktreeRemoveRequest, signal?: AbortSignal): Promise<WorktreeRemoveResult> {
    signal?.throwIfAborted()
    if (typeof request.path !== 'string' || request.path.length === 0) {
      throw new WorktreeManagerError('worktree-manager/invalid-argument', 'worktree path is required', { message: 'path is required' })
    }
    const worktreePath = await canonicalPath(request.path)
    const repositoryRoot = await canonicalPath(request.repositoryRoot)
    const gate = await this.deps.leases.acquireGateOrThrow(worktreePath, 1000, signal)
    try {
      signal?.throwIfAborted()
      let entries
      try {
        entries = await listGitWorktrees(repositoryRoot, signal)
      } catch (error: unknown) {
        throw new WorktreeManagerError('worktree-manager/not-found', `repository is not available: ${repositoryRoot}`, { path: worktreePath }, { cause: error })
      }
      const entry = entries.find(candidate => candidate.path === worktreePath && !candidate.main)
      if (entry === undefined) {
        throw new WorktreeManagerError('worktree-manager/not-found', `worktree is not registered: ${worktreePath}`, { path: worktreePath })
      }
      if (entry.locked) {
        throw new WorktreeManagerError('worktree-manager/locked', `worktree is locked in Git; unlock it before removal: ${worktreePath}`, { path: worktreePath })
      }

      const live = await this.deps.leases.holdersWhileGateHeld(worktreePath)
      if (live.length > 0) {
        const holders: WorktreeHolder[] = await this.withTitles(live.map(holder => holder.sessionId), signal)
          .then(map => live.map(holder => ({ sessionId: holder.sessionId, title: map.get(holder.sessionId) ?? null })))
        throw new WorktreeManagerError('worktree-manager/occupied', `worktree is in use by ${live.length} session(s)`, {
          path: worktreePath,
          holders,
        })
      }
      const reservation = await this.deps.leases.reservationWhileGateHeld(worktreePath)
      if (reservation !== null) {
        throw new WorktreeManagerError('worktree-manager/reserved', 'worktree is reserved and cannot be removed until the reservation is released or expires', {
          path: worktreePath,
          reservation,
        })
      }

      let registrationOnly = false
      let dirty: WorktreeDirtyStats | null = null
      try {
        await this.deps.leases.validate(worktreePath)
        dirty = await readDirtyStats(worktreePath, signal)
      } catch (error: unknown) {
        if (!(await pathExists(worktreePath))) {
          registrationOnly = true
        } else {
          throw new WorktreeManagerError('worktree-manager/command-failed', `could not inspect worktree before removal: ${errorMessage(error)}`, {
            path: worktreePath,
            message: errorMessage(error),
          }, { cause: error })
        }
      }

      if (dirty !== null && dirty.files > 0 && request.confirmDirty !== true) {
        throw new WorktreeManagerError('worktree-manager/dirty', `worktree has ${dirty.files} uncommitted changed file(s)`, {
          path: worktreePath,
          dirty,
        })
      }

      try {
        await removeGitWorktree(repositoryRoot, worktreePath, signal, dirty !== null && dirty.files > 0 && request.confirmDirty === true)
      } catch (error: unknown) {
        throw new WorktreeManagerError('worktree-manager/command-failed', `git worktree remove failed: ${errorMessage(error)}`, {
          path: worktreePath,
          message: errorMessage(error),
        }, { cause: error })
      }
      await this.deps.meta.delete(worktreePath).catch(error => {
        this.deps.logger?.warn(`removed worktree ${worktreePath}, but could not delete its metadata: ${errorMessage(error)}`)
      })
      this.invalidateInventory()
      return {
        path: worktreePath,
        branch: entry.branch,
        branchRetained: true,
        registrationOnly,
      }
    } finally {
      await gate.release()
    }
  }

  /** Locate the worktree containing one Session's effective working directory. */
  async locateSession(request: SessionWorktreeRequest, signal?: AbortSignal): Promise<SessionWorktreeMatch | null> {
    if (typeof request.sessionId !== 'string' || request.sessionId.length === 0) {
      throw new WorktreeManagerError('worktree-manager/invalid-argument', 'sessionId is required', { message: 'sessionId is required' })
    }
    const cwd = await this.sessionCwd(request.sessionId, signal)
    if (cwd === undefined) return null
    const workspace = this.workspaceForSession(request.sessionId) ?? this.workspaceByDirectory(cwd)
    if (workspace === undefined) return null
    const built = await this.buildWorkspace(workspace, signal)
    const worktree = built.rows.find(row => isWithin(row.path, cwd))
    return worktree === undefined ? null : { worktree, sessionId: request.sessionId }
  }

  private async buildWorkspace(workspace: WorkspaceLike, signal?: AbortSignal, withSessions = true): Promise<BuiltWorkspace> {
    signal?.throwIfAborted()
    const environment = this.deps.registry.environments.require(workspace.defaultEnvironmentId)
    const resources = environment.resources.map(resource => resource.path)
    const { repos, failures } = await discoverRepositories(resources, signal)
    const pending: PendingWorktree[] = []
    for (const repo of repos) {
      signal?.throwIfAborted()
      let entries
      try {
        entries = await listGitWorktrees(repo.root, signal)
      } catch (error: unknown) {
        if (signal?.aborted === true) throw error
        failures.push({ root: repo.root, message: errorMessage(error) })
        continue
      }
      const main = entries.find(candidate => candidate.main && !candidate.bare) ?? entries.find(candidate => !candidate.bare)
      const baseBranch = main?.branch ?? null
      for (const entry of entries) {
        if (entry.main || entry.bare) continue
        pending.push({
          index: pending.length,
          entry,
          repositoryRoot: repo.root,
          repositoryName: basename(repo.root),
          baseBranch,
        })
      }
    }
    const rows: WorktreeRow[] = new Array(pending.length)
    await mapLimit(pending, 6, async item => {
      signal?.throwIfAborted()
      const worktreePath = await canonicalPath(item.entry.path)
      const inspection = await inspectWorktree({ ...item.entry, path: worktreePath }, item.baseBranch, signal)
      rows[item.index] = {
        path: worktreePath,
        repositoryRoot: item.repositoryRoot,
        repositoryName: item.repositoryName,
        branch: item.entry.branch,
        missing: inspection.missing,
        locked: item.entry.locked,
        dirty: inspection.dirty,
        error: inspection.error,
        lastCommitAt: inspection.lastCommitAt,
        baseBranch: inspection.baseBranch,
        ahead: inspection.ahead,
        behind: inspection.behind,
        merged: inspection.merged,
        holders: [],
        sessions: [],
        reservation: null,
        meta: await this.deps.meta.get(worktreePath),
      }
    })
    if (withSessions) await this.attachSessions(rows, repos, signal)
    return {
      snapshot: { repos, failedRepos: failures, worktrees: rows },
      rows,
    }
  }

  private async attachSessions(rows: WorktreeRow[], repos: readonly RepoSummary[], signal?: AbortSignal): Promise<void> {
    if (rows.length === 0) return
    let records: SessionRecordLike[] = []
    try {
      records = await this.deps.sessionQuery.listSessions(signal)
    } catch (error: unknown) {
      if (signal?.aborted === true) throw error
      this.deps.logger?.warn(`could not list sessions for worktree association: ${errorMessage(error)}`)
    }
    const roots = [...rows.map(row => row.path), ...repos.map(repo => repo.root)]
    const canonicalByRaw = new Map<string, string>()
    const canonicalHeaderCwd = new Map<string, string>()
    const candidates: SessionRecordLike[] = []
    await mapLimit(records, 8, async record => {
      const raw = record.header.cwd
      if (typeof raw !== 'string' || raw.length === 0) return
      let cwd = canonicalByRaw.get(raw)
      if (cwd === undefined) {
        cwd = await canonicalPath(raw)
        canonicalByRaw.set(raw, cwd)
      }
      if (!roots.some(root => isWithin(root, cwd))) return
      canonicalHeaderCwd.set(record.header.id, cwd)
      candidates.push(record)
    })
    const effective = new Map<string, { cwd: string; live: boolean }>()
    await mapLimit(candidates, 8, async record => {
      // Reading a cold Session's effective working directory would restore its
      // whole log and projections. Inventory only observes live Sessions; for
      // historical Sessions it reads the persisted projection cache and falls
      // back to the recorded header directory.
      const cwd = record.live
        ? await this.sessionCwd(record.header.id, signal, record)
        : await canonicalPath(
            this.cachedWorkingDirectory(record.header)
              ?? canonicalHeaderCwd.get(record.header.id)
              ?? record.header.cwd
              ?? '',
          )
      if (cwd !== undefined) effective.set(record.header.id, { cwd, live: record.live })
    })
    const holderIds = new Map<string, string[]>()
    for (const row of rows) {
      try {
        const holders = await this.deps.leases.holders(row.path)
        holderIds.set(row.path, holders.map(holder => holder.sessionId))
        row.holders = holders.map(holder => ({ sessionId: holder.sessionId, title: null }))
      } catch (error: unknown) {
        if (signal?.aborted === true) throw error
        row.holders = []
        if (row.error === null) row.error = `lease inspection unavailable: ${errorMessage(error)}`
      }
      try {
        row.reservation = await this.deps.leases.reservation(row.path)
      } catch (error: unknown) {
        if (signal?.aborted === true) throw error
        row.reservation = null
        if (row.error === null) row.error = `reservation inspection unavailable: ${errorMessage(error)}`
      }
    }
    const titleIds = new Set<string>()
    for (const [sessionId, value] of effective) {
      if (rows.some(row => isWithin(row.path, value.cwd))) titleIds.add(sessionId)
    }
    for (const ids of holderIds.values()) for (const id of ids) titleIds.add(id)
    const titles = new Map<string, string>()
    const fallbackTitleIds: string[] = []
    for (const sessionId of titleIds) {
      const record = records.find(candidate => candidate.header.id === sessionId)
      const cached = record !== undefined && !record.live ? this.cachedTitle(record.header) : undefined
      if (cached !== undefined) titles.set(sessionId, cached)
      else fallbackTitleIds.push(sessionId)
    }
    for (const [sessionId, title] of await this.withTitles(fallbackTitleIds, signal)) {
      titles.set(sessionId, title)
    }
    for (const row of rows) {
      const sessions: WorktreeSessionRef[] = []
      for (const [sessionId, value] of effective) {
        if (!isWithin(row.path, value.cwd)) continue
        sessions.push({ sessionId, title: titles.get(sessionId) ?? null, live: value.live })
      }
      row.sessions = sessions.sort((left, right) => left.sessionId.localeCompare(right.sessionId))
      row.holders = row.holders.map(holder => ({ sessionId: holder.sessionId, title: titles.get(holder.sessionId) ?? null }))
    }
  }

  private async sessionCwd(sessionId: string, signal?: AbortSignal, record?: SessionRecordLike): Promise<string | undefined> {
    let observation: SessionObservationLike | undefined
    try {
      observation = await this.deps.sessionQuery.observeSession(sessionId, {
        ...signal === undefined ? {} : { signal },
        projectionMode: 'all',
      })
      const state = observation.data.getState('workingDirectory')
      const value = state?.value
      const raw = typeof value === 'string' && value.length > 0
        ? value
        : record?.header.cwd
          ?? (observation as unknown as { header?: { cwd?: string } }).header?.cwd
      if (raw === undefined || raw.length === 0) return undefined
      return await canonicalPath(raw)
    } catch (error: unknown) {
      if (signal?.aborted === true) throw error
      this.deps.logger?.warn(`could not inspect working directory of session ${sessionId}: ${errorMessage(error)}`)
      return record?.header.cwd === undefined || record.header.cwd.length === 0
        ? undefined
        : await canonicalPath(record.header.cwd)
    } finally {
      disposeObservation(observation)
    }
  }

  private async withTitles(sessionIds: readonly string[], signal?: AbortSignal): Promise<Map<string, string>> {
    const titles = new Map<string, string>()
    if (sessionIds.length === 0) return titles
    try {
      const results = await this.deps.sessionQuery.readTitleSnapshots(sessionIds, signal)
      for (const result of results) {
        if (result.status !== 'fulfilled') continue
        const title = result.value?.title?.title
        if (typeof title === 'string' && title.length > 0) titles.set(result.sessionId, title)
      }
    } catch (error: unknown) {
      if (signal?.aborted === true) throw error
      this.deps.logger?.warn(`could not read worktree session titles: ${errorMessage(error)}`)
    }
    return titles
  }

  private cachedWorkingDirectory(header: SessionRecordLike['header']): string | undefined {
    try {
      const value = this.deps.sessionProjections?.()?.getProjectionsFromCache(header, ['workingDirectory'])?.values?.['workingDirectory']
      return typeof value === 'string' && value.length > 0 ? value : undefined
    } catch {
      return undefined
    }
  }

  private cachedTitle(header: SessionRecordLike['header']): string | undefined {
    try {
      const projections = this.deps.sessionProjections?.()
      const snapshot = projections?.getProjectionsFromCache(header, ['title'])
        ?? projections?.getProjectionsFromCache(header, ['title'], { acceptLowerFormatVersion: true })
      const value = snapshot?.values?.['title']
      return typeof value === 'string' && value.length > 0 ? value : undefined
    } catch {
      return undefined
    }
  }

  /** Drop cached inventories after a lease, metadata or filesystem change. */
  invalidateInventory(): void {
    this.snapshotEpoch += 1
    this.snapshotCache.clear()
    this.snapshotInflight.clear()
  }

  private async validateParent(worktreePath: string, parentPath: string): Promise<void> {
    if (worktreePath === parentPath) {
      throw new WorktreeManagerError('worktree-manager/invalid-parent', 'a worktree cannot be its own parent', {
        path: worktreePath,
        parentPath,
      })
    }
    const info = await stat(parentPath).catch(() => null)
    if (info === null || !info.isDirectory()) {
      throw new WorktreeManagerError('worktree-manager/invalid-parent', `parent directory does not exist: ${parentPath}`, {
        path: worktreePath,
        parentPath,
      })
    }
    let cursor: string | undefined = parentPath
    const seen = new Set<string>()
    while (cursor !== undefined && !seen.has(cursor)) {
      if (cursor === worktreePath) {
        throw new WorktreeManagerError('worktree-manager/invalid-parent', 'parent assignment would create a cycle', {
          path: worktreePath,
          parentPath,
        })
      }
      seen.add(cursor)
      cursor = (await this.deps.meta.get(cursor)).parentPath
    }
  }

  /** Hide reservations whose TTL elapsed since the snapshot was cached. */
  private withoutExpiredReservations(snapshot: WorktreeListSnapshot): WorktreeListSnapshot {
    const now = Date.now()
    if (!snapshot.worktrees.some(row => row.reservation !== null && row.reservation.expiresAt <= now)) return snapshot
    return {
      ...snapshot,
      worktrees: snapshot.worktrees.map(row => row.reservation !== null && row.reservation.expiresAt <= now
        ? { ...row, reservation: null }
        : row),
    }
  }

  private workspaceByDirectory(path: string): WorkspaceLike | undefined {
    for (const workspace of this.deps.registry.list()) {
      try {
        const environment = this.deps.registry.environments.require(workspace.defaultEnvironmentId)
        if (environment.resources.some(resource => isWithin(resource.path, path))) return workspace
      } catch {
        // A workspace with an unavailable environment is simply not a match.
      }
    }
    return undefined
  }
}

function toWorkspaceSummary(workspace: WorkspaceLike): WorkspaceSummary {
  return { id: workspace.id, title: workspace.title }
}

/** Whether `child` equals or lies below `parent` by path-component containment. */
export function isWithin(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

function disposeObservation(observation: SessionObservationLike | undefined): void {
  if (observation === undefined) return
  try {
    if (typeof observation.dispose === 'function') observation.dispose()
    else {
      const disposeSymbol = (Symbol as unknown as { dispose?: symbol }).dispose
      const key = disposeSymbol ?? Symbol.for('Symbol.dispose')
      const disposer = observation[key]
      if (typeof disposer === 'function') (disposer as () => void).call(observation)
    }
  } catch {
    // Cleanup of a read-only observation must not mask the query result.
  }
}

async function mapLimit<T>(values: readonly T[], limit: number, worker: (value: T) => Promise<void>): Promise<void> {
  let next = 0
  const workers = Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (next < values.length) {
      const index = next
      next += 1
      await worker(values[index] as T)
    }
  })
  await Promise.all(workers)
}

async function pathExists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
