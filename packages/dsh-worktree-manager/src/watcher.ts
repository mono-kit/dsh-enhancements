/**
 * Filesystem watcher for the worktree inventory cache. It follows the same
 * shape as Orca's local worktree catalog: watches Git administration data for
 * worktree/ref/branch changes and linked worktree roots for dirty-state
 * changes, then invalidates the snapshot and re-warms it in the background.
 */

import { watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'

/** Paths whose Git state belongs in the watched inventory. */
export interface InventoryWatchTargets {
  readonly repos: readonly string[]
  readonly worktrees: readonly string[]
}

export interface InventoryWatcherOptions {
  /** Clear any cached inventory immediately when a watched change arrives. */
  readonly invalidate: () => void
  /** Rebuild and publish a fresh snapshot. */
  readonly refresh: () => Promise<unknown>
  /** Called after a background refresh publishes a new snapshot. */
  readonly onRefreshed?: (value: unknown) => void
  readonly onError?: (error: unknown) => void
  readonly debounceMs?: number
  readonly minRefreshIntervalMs?: number
}

interface WatchSpec {
  readonly path: string
  readonly recursive: boolean
}

interface GitDirs {
  readonly gitDir: string
  readonly commonDir: string
}

async function readGitDirs(checkoutPath: string): Promise<GitDirs | null> {
  try {
    const dotGit = join(checkoutPath, '.git')
    const info = await stat(dotGit)
    if (info.isDirectory()) return { gitDir: dotGit, commonDir: dotGit }
    const raw = await readFile(dotGit, 'utf8')
    const match = /^gitdir:\s*(.+?)\s*$/mu.exec(raw)
    if (match?.[1] === undefined) return null
    const gitDir = resolve(checkoutPath, match[1])
    const commonRaw = await readFile(join(gitDir, 'commondir'), 'utf8')
    const commonDir = resolve(gitDir, commonRaw.trim())
    return { gitDir, commonDir }
  } catch {
    return null
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

function ignoredByRootWatch(filename: string | Buffer | null): boolean {
  if (filename === null) return false
  const value = typeof filename === 'string' ? filename : filename.toString('utf8')
  return value.split(/[\\/]/u).some(part => part === '.git' || part === 'node_modules')
}

/**
 * Debounced watcher set. `sync` reconciles the watched paths with the latest
 * inventory; events invalidate first, then rebuild at most once per throttle.
 */
export class WorktreeInventoryWatcher {
  private readonly watchers = new Map<string, FSWatcher>()
  private closed = false
  private timer: NodeJS.Timeout | undefined
  private syncing: Promise<void> | undefined
  private pendingTargets: InventoryWatchTargets | undefined
  private refreshing = false
  private currentRefresh: Promise<void> | undefined
  private refreshAgain = false
  private lastRefreshAt = 0

  constructor(private readonly options: InventoryWatcherOptions) {}

  /** Invalidate the inventory and schedule a background rebuild. */
  invalidateAndRefresh(): void {
    this.changed()
  }

  /** Reconcile watchers with the repositories and worktrees in a snapshot. */
  sync(targets: InventoryWatchTargets): Promise<void> {
    if (this.closed) return Promise.resolve()
    this.pendingTargets = targets
    if (this.syncing !== undefined) return this.syncing
    this.syncing = (async () => {
      while (this.pendingTargets !== undefined) {
        const next = this.pendingTargets
        this.pendingTargets = undefined
        try {
          await this.apply(next)
        } catch (error: unknown) {
          this.options.onError?.(error)
        }
      }
    })().finally(() => {
      this.syncing = undefined
    })
    return this.syncing
  }

  /** Stop all watchers and wait for in-flight reconciliation. */
  async close(): Promise<void> {
    this.closed = true
    this.pendingTargets = undefined
    if (this.timer !== undefined) {
      clearTimeout(this.timer)
      this.timer = undefined
    }
    for (const watcher of this.watchers.values()) watcher.close()
    this.watchers.clear()
    await Promise.allSettled([this.syncing, this.currentRefresh])
  }

  private async apply(targets: InventoryWatchTargets): Promise<void> {
    const desired = new Map<string, WatchSpec>()
    const add = (path: string, recursive = false): void => {
      desired.set(`${recursive ? 'r' : 'd'}:${path}`, { path, recursive })
    }
    const seen = new Set<string>()
    for (const path of [...targets.repos, ...targets.worktrees]) {
      if (seen.has(path)) continue
      seen.add(path)
      const dirs = await readGitDirs(path)
      if (dirs === null) continue
      add(dirs.gitDir)
      if (dirs.commonDir !== dirs.gitDir) add(dirs.commonDir)
      const worktreesDir = join(dirs.commonDir, 'worktrees')
      if (await isDirectory(worktreesDir)) add(worktreesDir)
      const headsDir = join(dirs.commonDir, 'refs', 'heads')
      if (await isDirectory(headsDir)) add(headsDir)
    }
    for (const path of targets.worktrees) {
      if (await isDirectory(path)) {
        const dirs = await readGitDirs(path)
        if (dirs !== null) add(dirs.gitDir)
        add(path, true)
      }
    }
    for (const [key, watcher] of this.watchers) {
      if (desired.has(key)) continue
      watcher.close()
      this.watchers.delete(key)
    }
    for (const [key, spec] of desired) {
      if (this.watchers.has(key)) continue
      this.watchSpec(key, spec)
    }
  }

  private watchSpec(key: string, spec: WatchSpec): void {
    try {
      const watcher = watch(spec.path, { persistent: false, recursive: spec.recursive }, (_event, filename) => {
        if (this.closed) return
        if (spec.recursive && ignoredByRootWatch(filename)) return
        this.changed()
      })
      watcher.on('error', (error: unknown) => {
        if (this.closed) return
        watcher.close()
        if (this.watchers.get(key) === watcher) this.watchers.delete(key)
        this.options.onError?.(error)
        this.changed()
      })
      this.watchers.set(key, watcher)
    } catch (error: unknown) {
      this.options.onError?.(error)
      if (spec.recursive) {
        // Some platforms/filesystems reject recursive watches; a top-level watch
        // still catches root-level edits while Git admin watches catch HEAD/index.
        try {
          const fallback = watch(spec.path, { persistent: false }, (_event, filename) => {
            if (this.closed || ignoredByRootWatch(filename)) return
            this.changed()
          })
          fallback.on('error', (cause: unknown) => this.options.onError?.(cause))
          this.watchers.set(key, fallback)
        } catch {
          // No watcher available for this path; the TTL still recovers.
        }
      }
    }
  }

  private changed(): void {
    if (this.closed) return
    this.options.invalidate()
    if (this.timer !== undefined) clearTimeout(this.timer)
    const debounce = this.options.debounceMs ?? 300
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.refresh()
    }, debounce)
    this.timer.unref()
  }

  private async refresh(): Promise<void> {
    if (this.closed) return
    if (this.refreshing) {
      this.refreshAgain = true
      return
    }
    const wait = (this.options.minRefreshIntervalMs ?? 500) - (Date.now() - this.lastRefreshAt)
    if (wait > 0) {
      this.timer = setTimeout(() => {
        this.timer = undefined
        void this.refresh()
      }, wait)
      this.timer.unref()
      return
    }
    this.refreshing = true
    this.lastRefreshAt = Date.now()
    const work = (async () => {
      try {
        const value = await this.options.refresh()
        this.options.onRefreshed?.(value)
      } catch (error: unknown) {
        this.options.onError?.(error)
      } finally {
        this.refreshing = false
        if (this.refreshAgain) {
          this.refreshAgain = false
          this.changed()
        }
      }
    })()
    this.currentRefresh = work
    try {
      await work
    } finally {
      if (this.currentRefresh === work) this.currentRefresh = undefined
    }
  }
}
