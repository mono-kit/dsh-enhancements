/**
 * Working-directory integration: hold a Session's worktree lease before its
 * directory commit and release the old lease only after the commit succeeds.
 * The same hook covers `workingDirectory.set`, `ensure` and `setHost`.
 */

import { isWithin } from './core.ts'
import { findLinkedWorktreeRoot } from './leases.ts'
import type { HeldLease, LeaseCoordinator } from './leases.ts'

/** Small object surface of the DSH Agent needed here. */
export interface LeaseAgent {
  readonly id: string
  readonly session: { readonly id: string }
}

/** Minimal Host working-directory service used by the lease hook. */
export interface WorkingDirectoryLike {
  get(session: unknown): string
  host(session: unknown): { readonly id: string; readonly cwd: string } | undefined
}

/** Minimal filesystem resolver used to canonicalize a working-directory target. */
export interface FsLike {
  resolve(path: string, options?: { readonly cwd?: string; readonly signal?: AbortSignal }): Promise<unknown>
  processPath(target: unknown): string
}

/** Logger surface shared with the Cordis service. */
export interface AccessLogger {
  warn(message: string): void
}

interface HeldRecord {
  readonly root: string
  readonly lease: HeldLease
}

interface AccessRequest {
  readonly agent: LeaseAgent
  readonly path: string | null
  readonly signal: AbortSignal
}

/**
 * Lease state keyed by Session id, tied to actual working-directory commits.
 */
export class WorktreeLeaseAccess {
  private readonly held = new Map<string, HeldRecord>()
  private readonly queues = new Map<string, Promise<void>>()
  private disposed = false

  constructor(
    private readonly leases: LeaseCoordinator,
    private readonly workingDirectory: WorkingDirectoryLike,
    private readonly fs: FsLike,
    private readonly logger?: AccessLogger,
    private readonly onLeaseChange?: () => void,
  ) {}

  /** Waterfall listener for `working-directory/access`. */
  access(request: AccessRequest, next: () => Promise<string>): Promise<string> {
    return this.serialized(request.agent.session.id, () => this.accessNow(request, next))
  }

  private async accessNow(request: AccessRequest, next: () => Promise<string>): Promise<string> {
    const sessionId = request.agent.session.id
    const current = this.workingDirectory.get(request.agent.session)
    const requested = request.path ?? current
    let canonical: string
    try {
      const target = await this.fs.resolve(requested, { cwd: current, signal: request.signal })
      canonical = this.fs.processPath(target)
    } catch (error: unknown) {
      if (request.signal.aborted) throw error
      // A non-existent or malformed target is reported by the working-directory
      // service itself; the lease layer has no directory to protect.
      return next()
    }
    const root = await findLinkedWorktreeRoot(canonical)
    const previous = this.held.get(sessionId)

    if (root === null) {
      const result = await next()
      if (previous !== undefined) await this.releaseRecord(previous)
      return result
    }

    if (previous?.root === root) {
      const result = await next()
      if (this.workingDirectory.host(request.agent.session) !== undefined
        || !(await this.stillInside(root, request.agent.session))) {
        const record = this.held.get(sessionId)
        if (record !== undefined) await this.releaseRecord(record)
      }
      return result
    }

    // Acquire the new lease before publishing the new directory. The old lease
    // and the reservation stay in force until the commit succeeds, so a failed
    // commit leaves both the Session and the dispatcher's claim unchanged.
    const lease = await this.leases.acquireHolder(root, sessionId, request.signal, {
      deferReservationConsumption: true,
    })
    let committed = false
    try {
      const result = await next()
      committed = true
      const staying = this.workingDirectory.host(request.agent.session) === undefined
        && await this.stillInside(root, request.agent.session)
      if (staying) {
        if (lease.pendingReservationId !== undefined) {
          try {
            await this.leases.consumeEntryReservation(root, sessionId, lease.pendingReservationId)
          } catch (error: unknown) {
            // The directory is already committed and the holder still protects
            // the worktree; leaving the reservation in place is the safe side.
            this.logger?.warn(`could not consume worktree reservation after entering: ${String(error)}`)
          }
        }
        this.held.set(sessionId, { root, lease })
        this.onLeaseChange?.()
      } else {
        await lease.release()
      }
      if (previous !== undefined) await this.releaseRecord(previous)
      return result
    } catch (error: unknown) {
      if (!committed) await lease.release().catch(() => {})
      else if (!this.held.has(sessionId)) await lease.release().catch(() => {})
      throw error
    }
  }

  /** Synchronize the lease of a newly created or already mounted Agent. */
  attach(agent: LeaseAgent): Promise<void> {
    return this.serialized(agent.session.id, () => this.attachNow(agent))
  }

  private async attachNow(agent: LeaseAgent): Promise<void> {
    const sessionId = agent.session.id
    if (this.workingDirectory.host(agent.session) !== undefined) {
      const record = this.held.get(sessionId)
      if (record !== undefined) await this.releaseRecord(record)
      return
    }
    const current = this.workingDirectory.get(agent.session)
    let canonical: string
    try {
      canonical = this.fs.processPath(await this.fs.resolve(current))
    } catch {
      return
    }
    const root = await findLinkedWorktreeRoot(canonical)
    const previous = this.held.get(sessionId)
    if (root === null) {
      if (previous !== undefined) await this.releaseRecord(previous)
      return
    }
    if (previous?.root === root) return
    const lease = await this.leases.acquireHolder(root, sessionId)
    try {
      this.held.set(sessionId, { root, lease })
      this.onLeaseChange?.()
      if (previous !== undefined) await this.releaseRecord(previous)
    } catch (error: unknown) {
      await lease.release().catch(() => {})
      throw error
    }
  }

  /** Release a disposed Session's lease. */
  async release(sessionId: string): Promise<void> {
    await this.serialized(sessionId, async () => {
      const record = this.held.get(sessionId)
      if (record !== undefined) await this.releaseRecord(record)
    })
  }

  /** Release every lease on manager disposal. */
  async dispose(): Promise<void> {
    this.disposed = true
    await Promise.allSettled([...this.queues.values()])
    const records = [...this.held.values()]
    this.held.clear()
    await Promise.allSettled(records.map(record => record.lease.release()))
  }

  /** Whether this Session currently holds a lease. */
  holds(sessionId: string): boolean {
    return this.held.has(sessionId)
  }

  private async releaseRecord(record: HeldRecord): Promise<void> {
    try {
      await record.lease.release()
    } catch (error: unknown) {
      this.logger?.warn(`could not release worktree lease: ${String(error)}`)
    }
    for (const [sessionId, candidate] of this.held) {
      if (candidate === record) this.held.delete(sessionId)
    }
    this.onLeaseChange?.()
  }

  /** Compare the committed directory with a canonical root without depending on its spelling. */
  private async stillInside(root: string, session: unknown): Promise<boolean> {
    const current = this.workingDirectory.get(session)
    if (isWithin(root, current)) return true
    try {
      const canonical = this.fs.processPath(await this.fs.resolve(current))
      return isWithin(root, canonical)
    } catch {
      return false
    }
  }

  /** Serialize lease transitions of one Session so attach and access cannot race. */
  private serialized<T>(sessionId: string, operation: () => Promise<T>): Promise<T> {
    if (this.disposed) return Promise.reject(new Error('worktree lease access is disposed'))
    const previous = this.queues.get(sessionId) ?? Promise.resolve()
    const next = previous.catch(() => {}).then(operation)
    const tail = next.then(() => {}, () => {})
    this.queues.set(sessionId, tail)
    void tail.then(() => {
      if (this.queues.get(sessionId) === tail) this.queues.delete(sessionId)
    })
    return next
  }
}
