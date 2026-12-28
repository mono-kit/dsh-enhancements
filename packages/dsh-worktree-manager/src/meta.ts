/**
 * Worktree metadata store: one small JSON document per canonical worktree path.
 * Writes are serialized per path in this process and published with an atomic
 * rename; metadata is local and never mutates the worktree itself.
 */

import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { tryLockExclusive } from '@deepseek-ai/node-addon-system/flock'
import { WorktreeManagerError } from './errors.ts'
import type { WorktreeMeta, WorktreeMetaRequest, WorktreeStatus } from './types.ts'

const STATUSES: readonly WorktreeStatus[] = ['todo', 'in_progress', 'review', 'done']
const EMPTY_META: WorktreeMeta = { note: '', updatedAt: 0 }
const NOTE_LIMIT = 500
const PARENT_LIMIT = 4096
const TRANSACTION_LOCK_WAIT_MS = 5_000

/** Validate and normalize a metadata update before it touches storage. */
export function normalizeMetaRequest(request: WorktreeMetaRequest): WorktreeMetaRequest {
  if (typeof request.path !== 'string' || request.path.length === 0) {
    throw new TypeError('worktree path must be a non-empty string')
  }
  if (request.status !== undefined && request.status !== null && !STATUSES.includes(request.status)) {
    throw new TypeError(`unsupported worktree status: ${String(request.status)}`)
  }
  if (request.parentPath !== undefined && request.parentPath !== null) {
    if (typeof request.parentPath !== 'string') throw new TypeError('worktree parentPath must be a string or null')
    if (request.parentPath.length === 0) throw new TypeError('worktree parentPath must not be empty')
    if (request.parentPath.length > PARENT_LIMIT) throw new TypeError(`worktree parentPath must be at most ${PARENT_LIMIT} characters`)
  }
  if (request.note !== undefined) {
    if (typeof request.note !== 'string') throw new TypeError('worktree note must be a string')
    if (request.note.length > NOTE_LIMIT) throw new TypeError(`worktree note must be at most ${NOTE_LIMIT} characters`)
  }
  return {
    path: request.path,
    ...request.status === undefined ? {} : { status: request.status },
    ...request.parentPath === undefined ? {} : { parentPath: request.parentPath },
    ...request.note === undefined ? {} : {
      note: request.note.replace(/[\r\n]+/gu, ' ').trim(),
    },
  }
}

/** Validates a stored metadata document read from disk. */
function parseStoredMeta(raw: string): WorktreeMeta {
  const value = JSON.parse(raw) as Record<string, unknown>
  if (value === null || typeof value !== 'object') throw new TypeError('metadata is not an object')
  const status = value.status
  if (status !== undefined && (typeof status !== 'string' || !STATUSES.includes(status as WorktreeStatus))) {
    throw new TypeError('metadata status is invalid')
  }
  const parentPath = value.parentPath
  if (parentPath !== undefined && (typeof parentPath !== 'string' || parentPath.length === 0 || parentPath.length > PARENT_LIMIT)) {
    throw new TypeError('metadata parentPath is invalid')
  }
  const note = value.note
  if (typeof note !== 'string') throw new TypeError('metadata note is invalid')
  const updatedAt = value.updatedAt
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) throw new TypeError('metadata updatedAt is invalid')
  return {
    ...status === undefined ? {} : { status: status as WorktreeStatus },
    ...parentPath === undefined ? {} : { parentPath },
    note,
    updatedAt,
  }
}

/**
 * Durable local status/note storage for worktrees.
 */
export class MetaStore {
  private readonly queues = new Map<string, Promise<void>>()
  private transactionTail: Promise<void> = Promise.resolve()

  /** @param directory - directory that owns hashed metadata documents. */
  constructor(private readonly directory: string) {}

  /** Read metadata for a path, returning the empty value when none exists. */
  async get(path: string): Promise<WorktreeMeta> {
    try {
      return parseStoredMeta(await readFile(this.fileFor(path), 'utf8'))
    } catch (error: unknown) {
      if (isNotFound(error) || error instanceof SyntaxError || error instanceof TypeError) {
        if (!isNotFound(error)) this.warn(`ignoring invalid metadata for ${path}: ${String(error)}`)
        return { ...EMPTY_META }
      }
      throw error
    }
  }

  /** Apply a partial update and return the persisted metadata. */
  async update(request: WorktreeMetaRequest): Promise<WorktreeMeta> {
    const normalized = normalizeMetaRequest(request)
    return this.serialized(normalized.path, async () => {
      const current = await this.get(normalized.path)
      const next: WorktreeMeta = {
        ...normalized.status === null
          ? {}
          : normalized.status === undefined
            ? current.status === undefined ? {} : { status: current.status }
            : { status: normalized.status },
        ...normalized.parentPath === null
          ? {}
          : normalized.parentPath === undefined
            ? current.parentPath === undefined ? {} : { parentPath: current.parentPath }
            : { parentPath: normalized.parentPath },
        note: normalized.note === undefined ? current.note : normalized.note,
        updatedAt: Date.now(),
      }
      const file = this.fileFor(normalized.path)
      await mkdir(dirname(file), { recursive: true, mode: 0o700 })
      const temporary = `${file}.${randomUUID()}.tmp`
      await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      try {
        await rename(temporary, file)
      } catch (error: unknown) {
        await unlink(temporary).catch(() => {})
        throw error
      }
      return next
    })
  }

  /** Remove metadata for a deleted or cleaned worktree. Missing files are ignored. */
  async delete(path: string): Promise<void> {
    await this.serialized(path, async () => {
      try {
        await unlink(this.fileFor(path))
      } catch (error: unknown) {
        if (!isNotFound(error)) throw error
      }
    })
  }

  /**
   * Run a read-validate-write transaction over metadata. Transactions are
   * serialized across this store and, where native POSIX flock is available,
   * across managers sharing the same metadata directory. Keep the operation
   * short and do not call `transaction` recursively.
   */
  async transaction<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.transactionTail
    let releaseTurn!: () => void
    this.transactionTail = previous.then(() => new Promise<void>(resolve => {
      releaseTurn = resolve
    }))
    await previous
    let releaseLock: (() => Promise<void>) | undefined
    try {
      releaseLock = await this.acquireTransactionLock()
      return await operation()
    } finally {
      try {
        await releaseLock?.()
      } finally {
        releaseTurn()
      }
    }
  }

  private fileFor(path: string): string {
    const digest = createHash('sha256').update(path, 'utf8').digest('hex').slice(0, 40)
    return join(this.directory, `${digest}.json`)
  }

  private async acquireTransactionLock(): Promise<(() => Promise<void>) | undefined> {
    // Metadata stays available on platforms without the native binding; the
    // in-process transaction chain above still serializes this manager.
    if (process.platform !== 'linux' && process.platform !== 'darwin') return undefined
    await mkdir(this.directory, { recursive: true, mode: 0o700 })
    const lockFile = join(this.directory, '.transaction.lock')
    const deadline = Date.now() + TRANSACTION_LOCK_WAIT_MS
    while (true) {
      const handle = await open(lockFile, 'a+', 0o600)
      try {
        await tryLockExclusive(handle.fd)
        let released = false
        return async () => {
          if (released) return
          released = true
          await handle.close()
        }
      } catch (error: unknown) {
        await handle.close().catch(() => {})
        const code = (error as NodeJS.ErrnoException | null)?.code
        if (code === 'ERR_FLOCK_UNSUPPORTED_PLATFORM') return undefined
        if (code !== 'EAGAIN' && code !== 'EWOULDBLOCK') throw error
        if (Date.now() >= deadline) {
          throw new WorktreeManagerError('worktree-manager/busy', 'timed out waiting for the metadata transaction lock')
        }
        await sleep(10)
      }
    }
  }

  private serialized<T>(path: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(path) ?? Promise.resolve()
    const next = previous.catch(() => {}).then(operation)
    const tail = next.then(() => {}, () => {})
    this.queues.set(path, tail)
    void tail.then(() => {
      if (this.queues.get(path) === tail) this.queues.delete(path)
    })
    return next
  }

  private warn(message: string): void {
    // The Host service owns visible logging; the store only reports corruption.
    console.warn(`dsh-worktree-manager: ${message}`)
  }
}

function isNotFound(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
}
