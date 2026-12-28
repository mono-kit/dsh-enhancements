/**
 * Cross-process worktree occupancy leases built from the native exclusive
 * flock contract.
 *
 * Each Session holds one exclusive lock on `holders/<sessionId>.lock` for as
 * long as its working directory is inside a linked worktree. Entry and removal
 * both briefly take the exclusive per-worktree `gate.lock`; removal keeps it
 * for the whole deletion. A new entrant therefore waits while removal runs and
 * revalidates the worktree after acquiring its own holder. A crashed process
 * loses its kernel lock automatically, and its holder file is collected under
 * the gate by a later removal or probe.
 *
 * A reservation is a durable, time-limited claim kept in the same per-worktree
 * state directory. It exists to hand an idle worktree to a Session that has
 * not entered yet: under the gate it excludes other reservations and live
 * holders, blocks removal, rejects entries by other Sessions, and is consumed
 * when its own Session acquires the holder.
 *
 * @upstream-gap worktree-occupancy-lease
 * @upstream-gap worktree-placement-reservation
 */

import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import type { FileHandle } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { tryLockExclusive } from '@deepseek-ai/node-addon-system/flock'
import { WorktreeManagerError } from './errors.ts'
import type {
  WorktreeReleaseRequest,
  WorktreeReleaseResult,
  WorktreeReservation,
  WorktreeReserveRequest,
} from './types.ts'

/** Default lifetime of a reservation before an abandoned dispatch lets it lapse. */
export const DEFAULT_RESERVATION_TTL_MS = 300_000
/** Longest accepted reservation lifetime. */
export const MAX_RESERVATION_TTL_MS = 86_400_000
const OWNER_LIMIT = 200
const LABEL_LIMIT = 200
const SESSION_ID_LIMIT = 300

/** One lock file kept open by this process. */
export interface GateToken {
  /** Close the descriptor, releasing the kernel lock. Idempotent. */
  release(): Promise<void>
}

/** One Session's held worktree lease. */
export interface HeldLease {
  /** Session that owns this lease. */
  readonly sessionId: string
  /** Canonical linked-worktree root. */
  readonly worktreePath: string
  /**
   * Reservation observed for this Session when entry defers its consumption.
   * The caller consumes it only after the working-directory commit succeeds.
   */
  readonly pendingReservationId?: string
  /** Close the holder descriptor; the empty holder file remains until swept. */
  release(): Promise<void>
}

/** Options for acquiring a holder as part of a working-directory transition. */
export interface AcquireHolderOptions {
  /**
   * Keep the matching reservation active until the caller commits to staying in
   * the worktree, then call `consumeEntryReservation`. A failed commit therefore
   * leaves the reservation in force instead of silently dropping it.
   */
  readonly deferReservationConsumption?: boolean
}

interface HolderToken {
  sessionId: string
  filePath: string
}

/** Why one holder probe succeeded or found a live owner. */
type HolderProbe = { kind: 'live'; token: HolderToken } | { kind: 'stale'; filePath: string }

type ReservationState =
  | { kind: 'none' }
  | { kind: 'invalid' }
  | { kind: 'expired'; reservation: WorktreeReservation }
  | { kind: 'active'; reservation: WorktreeReservation }

/**
 * Coordinates per-worktree gate and per-Session holder locks.
 */
export class LeaseCoordinator {
  /** @param directory - stable state directory outside every worktree. */
  constructor(private readonly directory: string) {}

  /** Whether this platform provides the native POSIX flock binding. */
  static supported(): boolean {
    return process.platform === 'linux' || process.platform === 'darwin'
  }

  /** Acquire one Session's long-held holder lock for a worktree. */
  async acquireHolder(
    worktreePath: string,
    sessionId: string,
    signal?: AbortSignal,
    options: AcquireHolderOptions = {},
  ): Promise<HeldLease> {
    this.assertSupported()
    signal?.throwIfAborted()
    const gate = await this.acquireGateOrThrow(worktreePath, 1500, signal)
    let handle: FileHandle | undefined
    try {
      const pending = await this.readReservation(worktreePath)
      let consumeReservation = false
      let pendingReservationId: string | undefined
      if (pending.kind === 'active') {
        if (pending.reservation.sessionId !== sessionId) throw reservedError(worktreePath, pending.reservation)
        if (options.deferReservationConsumption === true) pendingReservationId = pending.reservation.id
        else consumeReservation = true
      } else if (pending.kind === 'expired' || pending.kind === 'invalid') {
        await this.removeReservationFile(worktreePath)
      }
      const holderPath = join(this.holdersDirectory(worktreePath), `${encodeURIComponent(sessionId)}.lock`)
      await mkdir(dirname(holderPath), { recursive: true, mode: 0o700 })
      handle = await openAndLock(holderPath)
      if (handle === undefined) {
        throw new WorktreeManagerError('worktree-manager/lease-busy', `Session ${sessionId} already holds a lease for ${worktreePath}`, { path: worktreePath })
      }
      try {
        await validateWorktreePath(worktreePath)
      } catch (error: unknown) {
        await handle.close().catch(() => {})
        throw error
      }
      try {
        await handle.truncate(0)
        await handle.writeFile(`${JSON.stringify({ sessionId, acquiredAt: Date.now() })}\n`, 'utf8')
      } catch (error: unknown) {
        await handle.close().catch(() => {})
        throw error
      }
      if (consumeReservation) {
        try {
          await this.removeReservationFile(worktreePath)
        } catch (error: unknown) {
          await handle.close().catch(() => {})
          throw error
        }
      }
      const lockedHandle = handle
      let released = false
      return {
        sessionId,
        worktreePath,
        ...pendingReservationId === undefined ? {} : { pendingReservationId },
        async release(): Promise<void> {
          if (released) return
          released = true
          await lockedHandle.close()
        },
      }
    } finally {
      await gate.release()
    }
  }

  /**
   * Consume the exact reservation observed when a deferred entry acquired its
   * holder. Called after the working-directory commit succeeds. A missing,
   * expired, or replaced record is left for normal expiry/gate cleanup.
   */
  async consumeEntryReservation(worktreePath: string, sessionId: string, reservationId: string): Promise<boolean> {
    this.assertSupported()
    const gate = await this.acquireGateOrThrow(worktreePath, 1500)
    try {
      const state = await this.readReservation(worktreePath)
      if ((state.kind === 'active' || state.kind === 'expired')
        && state.reservation.id === reservationId
        && state.reservation.sessionId === sessionId) {
        await this.removeReservationFile(worktreePath)
        return true
      }
      return false
    } finally {
      await gate.release()
    }
  }

  /**
   * Read the active reservation without taking the gate. Inventory reads use
   * this; an expired or unreadable record is reported as absent and collected
   * later under the gate.
   */
  async reservation(worktreePath: string): Promise<WorktreeReservation | null> {
    this.assertSupported()
    const state = await this.readReservation(worktreePath)
    return state.kind === 'active' ? state.reservation : null
  }

  /**
   * Read the active reservation while the caller holds the worktree gate,
   * collecting an expired or unreadable record.
   */
  async reservationWhileGateHeld(worktreePath: string): Promise<WorktreeReservation | null> {
    this.assertSupported()
    const state = await this.readReservation(worktreePath)
    if (state.kind === 'expired' || state.kind === 'invalid') await this.removeReservationFile(worktreePath)
    return state.kind === 'active' ? state.reservation : null
  }

  /**
   * Reserve an idle, unreserved worktree for one not-yet-entered Session.
   * Re-reserving with the same owner and Session extends the reservation; any
   * other active reservation, or any live holder, refuses the request.
   */
  async reserve(
    worktreePath: string,
    request: Omit<WorktreeReserveRequest, 'path'>,
    signal?: AbortSignal,
  ): Promise<WorktreeReservation> {
    this.assertSupported()
    signal?.throwIfAborted()
    const input = normalizeReservationRequest(request)
    const gate = await this.acquireGateOrThrow(worktreePath, 1500, signal)
    try {
      await validateWorktreePath(worktreePath)
      const now = Date.now()
      const existing = await this.readReservation(worktreePath)
      if (existing.kind === 'active') {
        const current = existing.reservation
        if (current.owner === input.owner && current.sessionId === input.sessionId) {
          const renewed: WorktreeReservation = {
            ...current,
            ...input.label === undefined ? {} : { label: input.label },
            expiresAt: now + input.ttlMs,
          }
          await this.writeReservation(worktreePath, renewed)
          return renewed
        }
        throw reservedError(worktreePath, current)
      }
      if (existing.kind === 'expired' || existing.kind === 'invalid') await this.removeReservationFile(worktreePath)
      const holders = await this.holdersWhileGateHeld(worktreePath)
      if (holders.length > 0) {
        throw new WorktreeManagerError('worktree-manager/occupied', `worktree is in use by ${holders.length} session(s)`, {
          path: worktreePath,
          holders: holders.map(holder => ({ sessionId: holder.sessionId, title: null })),
        })
      }
      const reservation: WorktreeReservation = {
        id: randomUUID(),
        path: worktreePath,
        owner: input.owner,
        ...input.label === undefined ? {} : { label: input.label },
        sessionId: input.sessionId,
        createdAt: now,
        expiresAt: now + input.ttlMs,
      }
      await this.writeReservation(worktreePath, reservation)
      return reservation
    } finally {
      await gate.release()
    }
  }

  /**
   * Release a reservation by id and owner. A missing or expired reservation is
   * reported as not released so retries after success stay idempotent.
   */
  async releaseReservation(
    worktreePath: string,
    request: Omit<WorktreeReleaseRequest, 'path'>,
    signal?: AbortSignal,
  ): Promise<WorktreeReleaseResult> {
    this.assertSupported()
    signal?.throwIfAborted()
    const id = requireNonEmpty(request.id, 'reservation id', 200)
    const owner = requireNonEmpty(request.owner, 'reservation owner', OWNER_LIMIT)
    const gate = await this.acquireGateOrThrow(worktreePath, 1500, signal)
    try {
      const state = await this.readReservation(worktreePath)
      if (state.kind !== 'active') {
        if (state.kind === 'expired' || state.kind === 'invalid') await this.removeReservationFile(worktreePath)
        return { released: false }
      }
      if (state.reservation.id !== id || state.reservation.owner !== owner) {
        throw new WorktreeManagerError('worktree-manager/reservation-mismatch', 'reservation id or owner does not match the active reservation', {
          path: worktreePath,
          reservationId: id,
        })
      }
      await this.removeReservationFile(worktreePath)
      return { released: true }
    } finally {
      await gate.release()
    }
  }

  /** Acquire the short-lived or deletion-long per-worktree gate. Returns null on contention or timeout. */
  async acquireGate(worktreePath: string, waitMs = 500, signal?: AbortSignal): Promise<GateToken | null> {
    this.assertSupported()
    const deadline = Date.now() + waitMs
    const path = join(this.worktreeDirectory(worktreePath), 'gate.lock')
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    while (true) {
      signal?.throwIfAborted()
      const handle = await openAndLock(path)
      if (handle !== undefined) {
        let released = false
        return {
          async release(): Promise<void> {
            if (released) return
            released = true
            await handle.close()
          },
        }
      }
      if (Date.now() >= deadline) return null
      await sleep(15, undefined, { signal })
    }
  }

  /** Acquire the gate or report that another manager operation is busy. */
  async acquireGateOrThrow(worktreePath: string, waitMs = 500, signal?: AbortSignal): Promise<GateToken> {
    const gate = await this.acquireGate(worktreePath, waitMs, signal)
    if (gate === null) {
      throw new WorktreeManagerError('worktree-manager/busy', `another worktree operation is in progress for ${worktreePath}`, { path: worktreePath })
    }
    return gate
  }

  /** List live holders by probing every holder file with a nonblocking exclusive lock. */
  async holders(worktreePath: string): Promise<{ sessionId: string }[]> {
    this.assertSupported()
    const gate = await this.acquireGate(worktreePath, 200)
    // A removal may hold the gate while deleting. An inventory read never
    // blocks on it and simply reports no live holder while the removal runs.
    if (gate === null) return []
    try {
      const probes = await this.probeHolders(worktreePath, true)
      return probes.filter((probe): probe is Extract<HolderProbe, { kind: 'live' }> => probe.kind === 'live')
        .map(probe => ({ sessionId: probe.token.sessionId }))
        .sort((left, right) => left.sessionId.localeCompare(right.sessionId))
    } finally {
      await gate.release()
    }
  }

  /**
   * Probe holders while the caller holds the worktree gate. Stale holder files
   * are removed here so repeated crashes do not accumulate.
   */
  async holdersWhileGateHeld(worktreePath: string): Promise<{ sessionId: string }[]> {
    this.assertSupported()
    const probes = await this.probeHolders(worktreePath, true)
    return probes.filter((probe): probe is Extract<HolderProbe, { kind: 'live' }> => probe.kind === 'live')
      .map(probe => ({ sessionId: probe.token.sessionId }))
      .sort((left, right) => left.sessionId.localeCompare(right.sessionId))
  }

  /** Validate that a path is a linked checkout whose Git administration still exists. */
  async validate(worktreePath: string): Promise<void> {
    await validateWorktreePath(worktreePath)
  }

  private async probeHolders(worktreePath: string, sweep: boolean): Promise<HolderProbe[]> {
    const directory = this.holdersDirectory(worktreePath)
    let names: string[]
    try {
      names = await readdir(directory)
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException | null)?.code === 'ENOENT') return []
      throw error
    }
    const probes: HolderProbe[] = []
    for (const name of names) {
      if (!name.endsWith('.lock')) continue
      const filePath = join(directory, name)
      let handle: FileHandle
      try {
        handle = await open(filePath, 'r+')
      } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException | null)?.code === 'ENOENT') continue
        throw error
      }
      let locked = false
      try {
        try {
          await tryLockExclusive(handle.fd)
          locked = true
        } catch (error: unknown) {
          if (!isContention(error)) throw error
        }
        if (locked) {
          probes.push({ kind: 'stale', filePath })
          if (sweep) await unlink(filePath).catch(error => {
            if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') throw error
          })
        } else {
          let sessionId: string | undefined
          try {
            const raw = await readFile(filePath, 'utf8')
            const parsed = JSON.parse(raw) as { sessionId?: unknown }
            if (typeof parsed.sessionId === 'string' && parsed.sessionId.length > 0) sessionId = parsed.sessionId
          } catch {
            // A live holder from an interrupted write still has a filename identity.
          }
          sessionId ??= decodeHolderName(name)
          if (sessionId !== undefined) probes.push({ kind: 'live', token: { sessionId, filePath } })
        }
      } finally {
        await handle.close().catch(() => {})
      }
    }
    return probes
  }

  private worktreeDirectory(worktreePath: string): string {
    const digest = createHash('sha256').update(worktreePath, 'utf8').digest('hex').slice(0, 40)
    return join(this.directory, 'worktrees', digest)
  }

  private holdersDirectory(worktreePath: string): string {
    return join(this.worktreeDirectory(worktreePath), 'holders')
  }

  private reservationFile(worktreePath: string): string {
    return join(this.worktreeDirectory(worktreePath), 'reservation.json')
  }

  private async readReservation(worktreePath: string): Promise<ReservationState> {
    let raw: string
    try {
      raw = await readFile(this.reservationFile(worktreePath), 'utf8')
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException | null)?.code === 'ENOENT') return { kind: 'none' }
      throw error
    }
    const reservation = parseReservation(raw)
    if (reservation === null || reservation.path !== worktreePath) return { kind: 'invalid' }
    if (reservation.expiresAt <= Date.now()) return { kind: 'expired', reservation }
    return { kind: 'active', reservation }
  }

  private async writeReservation(worktreePath: string, reservation: WorktreeReservation): Promise<void> {
    const file = this.reservationFile(worktreePath)
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    const temporary = `${file}.${randomUUID()}.tmp`
    await writeFile(temporary, `${JSON.stringify(reservation, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    try {
      await rename(temporary, file)
    } catch (error: unknown) {
      await unlink(temporary).catch(() => {})
      throw error
    }
  }

  private async removeReservationFile(worktreePath: string): Promise<void> {
    try {
      await unlink(this.reservationFile(worktreePath))
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') throw error
    }
  }

  private assertSupported(): void {
    if (!LeaseCoordinator.supported()) {
      throw new WorktreeManagerError('worktree-manager/lease-unsupported', `worktree leases are unavailable on ${process.platform}`, {
        message: `worktree leases require POSIX flock (linux or darwin); this host is ${process.platform}`,
      })
    }
  }
}

function reservedError(worktreePath: string, reservation: WorktreeReservation): WorktreeManagerError {
  return new WorktreeManagerError('worktree-manager/reserved', `worktree is reserved for another session: ${worktreePath}`, {
    path: worktreePath,
    reservation,
  })
}

function normalizeReservationRequest(request: Omit<WorktreeReserveRequest, 'path'>): {
  owner: string
  sessionId: string
  label?: string
  ttlMs: number
} {
  const owner = requireNonEmpty(request.owner, 'owner', OWNER_LIMIT)
  const sessionId = requireNonEmpty(request.sessionId, 'sessionId', SESSION_ID_LIMIT)
  let label: string | undefined
  if (request.label !== undefined) {
    if (typeof request.label !== 'string') throw invalidArgument('reservation label must be a string')
    const normalized = request.label.replace(/[\r\n]+/gu, ' ').trim()
    if (normalized.length > LABEL_LIMIT) throw invalidArgument(`reservation label must be at most ${LABEL_LIMIT} characters`)
    if (normalized.length > 0) label = normalized
  }
  let ttlMs = DEFAULT_RESERVATION_TTL_MS
  if (request.ttlMs !== undefined) {
    if (typeof request.ttlMs !== 'number' || !Number.isFinite(request.ttlMs) || request.ttlMs < 1) {
      throw invalidArgument('reservation ttlMs must be a positive number of milliseconds')
    }
    if (request.ttlMs > MAX_RESERVATION_TTL_MS) {
      throw invalidArgument(`reservation ttlMs must not exceed ${MAX_RESERVATION_TTL_MS} milliseconds`)
    }
    ttlMs = Math.floor(request.ttlMs)
  }
  return { owner, sessionId, ...label === undefined ? {} : { label }, ttlMs }
}

function requireNonEmpty(value: unknown, name: string, limit: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw invalidArgument(`reservation ${name} must be a non-empty string`)
  if (value.length > limit) throw invalidArgument(`reservation ${name} must be at most ${limit} characters`)
  return value
}

function invalidArgument(message: string): WorktreeManagerError {
  return new WorktreeManagerError('worktree-manager/invalid-argument', message, { message })
}

function parseReservation(raw: string): WorktreeReservation | null {
  try {
    const value = JSON.parse(raw) as Record<string, unknown>
    if (value === null || typeof value !== 'object') return null
    const { id, path, owner, label, sessionId, createdAt, expiresAt } = value
    if (typeof id !== 'string' || id.length === 0
      || typeof path !== 'string' || path.length === 0
      || typeof owner !== 'string' || owner.length === 0
      || typeof sessionId !== 'string' || sessionId.length === 0
      || (label !== undefined && typeof label !== 'string')
      || typeof createdAt !== 'number' || !Number.isFinite(createdAt)
      || typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) return null
    return {
      id,
      path,
      owner,
      ...label === undefined ? {} : { label },
      sessionId,
      createdAt,
      expiresAt,
    }
  } catch {
    return null
  }
}

/**
 * Read the admin directory of a real linked-worktree checkout. Both the
 * `commondir` and `gitdir` back-pointer must be present and the back-pointer
 * must name this checkout; submodules and copied checkouts are not linked
 * worktrees. Returns null for any other directory.
 */
async function linkedWorktreeAdminDirectory(worktreePath: string): Promise<string | null> {
  try {
    if (!(await stat(join(worktreePath, '.git'))).isFile()) return null
    const gitFile = await readFile(join(worktreePath, '.git'), 'utf8')
    const match = /^gitdir:\s*(.+?)\s*$/mu.exec(gitFile)
    if (match?.[1] === undefined) return null
    const gitDir = resolve(worktreePath, match[1])
    if (!(await stat(gitDir)).isDirectory()) return null
    const commonFile = await readFile(join(gitDir, 'commondir'), 'utf8')
    const commonDir = resolve(gitDir, commonFile.trim())
    if (!(await stat(commonDir)).isDirectory()) return null
    const backPointer = (await readFile(join(gitDir, 'gitdir'), 'utf8')).trim()
    if (backPointer.length === 0) return null
    const back = resolve(gitDir, backPointer)
    if (basename(back) !== '.git') return null
    const [checkout, pointedCheckout] = await Promise.all([
      realpath(worktreePath),
      realpath(dirname(back)),
    ])
    return checkout === pointedCheckout ? gitDir : null
  } catch {
    return null
  }
}

/**
 * Find the nearest ancestor directory that is a linked-worktree checkout.
 * A submodule's `.git` file is also a pointer, so only a validated linked
 * worktree counts; for a submodule nested inside a linked worktree, walking
 * upward still finds the enclosing checkout. A nested ordinary repository is
 * not itself a linked worktree, but the walk continues through its `.git`
 * directory so a directory physically inside an enclosing linked worktree
 * remains protected. Returns null only when no ancestor is a linked worktree.
 */
export async function findLinkedWorktreeRoot(startPath: string): Promise<string | null> {
  let current = resolve(startPath)
  try {
    const info = await stat(current)
    if (!info.isDirectory()) current = dirname(current)
  } catch {
    // The working-directory service reports a missing target; walk from its
    // parent so an existing ancestor worktree is still discoverable.
  }
  while (true) {
    try {
      const gitInfo = await stat(join(current, '.git'))
      if (gitInfo.isFile()) {
        if (await linkedWorktreeAdminDirectory(current) !== null) return current
      }
      // A `.git` directory marks a main checkout, not a linked worktree. It may
      // still be nested inside an enclosing linked worktree, so keep walking.
    } catch {
      // Keep walking up.
    }
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

/** Check that the linked-worktree directory and its Git administration still exist. */
export async function validateWorktreePath(worktreePath: string): Promise<void> {
  let info
  try {
    info = await stat(worktreePath)
  } catch {
    throw new WorktreeManagerError('worktree-manager/not-found', `worktree directory does not exist: ${worktreePath}`, { path: worktreePath })
  }
  if (!info.isDirectory()) {
    throw new WorktreeManagerError('worktree-manager/not-found', `worktree path is not a directory: ${worktreePath}`, { path: worktreePath })
  }
  if (await linkedWorktreeAdminDirectory(worktreePath) === null) {
    throw new WorktreeManagerError('worktree-manager/not-found', `worktree registration is missing or incomplete: ${worktreePath}`, { path: worktreePath })
  }
}

/**
 * Open and exclusively lock a lock file without ever unlinking it on success.
 * A pathname replacement between open and lock is detected by inode comparison.
 */
async function openAndLock(path: string): Promise<FileHandle | undefined> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let handle: FileHandle
    try {
      handle = await open(path, 'a+', 0o600)
    } catch (error: unknown) {
      throw flockError(error)
    }
    try {
      try {
        await tryLockExclusive(handle.fd)
      } catch (error: unknown) {
        if (isContention(error)) {
          await handle.close().catch(() => {})
          return undefined
        }
        throw flockError(error)
      }
      const held = await handle.stat({ bigint: true })
      const current = await stat(path, { bigint: true }).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException | null)?.code === 'ENOENT') return undefined
        throw error
      })
      if (current !== undefined && current.ino === held.ino && current.dev === held.dev) return handle
    } catch (error: unknown) {
      await handle.close().catch(() => {})
      throw error
    }
    await handle.close().catch(() => {})
  }
  return undefined
}

function isContention(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code
  return code === 'EAGAIN' || code === 'EWOULDBLOCK'
}

function flockError(error: unknown): unknown {
  const code = (error as NodeJS.ErrnoException | null)?.code
  if (code === 'ERR_FLOCK_UNSUPPORTED_PLATFORM') {
    return new WorktreeManagerError('worktree-manager/lease-unsupported', 'native worktree leases are unsupported on this platform', {
      message: (error instanceof Error ? error.message : String(error)),
    })
  }
  return error
}

function decodeHolderName(name: string): string | undefined {
  try {
    const decoded = decodeURIComponent(name.slice(0, -'.lock'.length))
    return decoded.length === 0 ? undefined : decoded
  } catch {
    return undefined
  }
}
