/**
 * Read-only Git discovery and the guarded removal command. All calls use argv
 * arrays without a shell, bounded output, timeouts and a caller signal.
 */

import { execFile } from 'node:child_process'
import { lstat, readdir, realpath } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import type { RepoFailure, WorktreeDirtyStats } from './types.ts'

const GIT_TIMEOUT_MS = 15_000
const REMOVE_TIMEOUT_MS = 60_000
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024

/** One parsed entry of `git worktree list --porcelain`. */
export interface GitWorktreeEntry {
  path: string
  head: string | null
  branch: string | null
  bare: boolean
  locked: boolean
  prunable: boolean
  main: boolean
}

/** Result of inspecting one worktree checkout. */
export interface WorktreeInspection {
  missing: boolean
  dirty: WorktreeDirtyStats | null
  error: string | null
  lastCommitAt: number | null
  baseBranch: string | null
  ahead: number | null
  behind: number | null
  merged: boolean | null
}

interface GitResult {
  stdout: string
  stderr: string
}

/** Run one Git command with a fixed environment and cancellation. */
export function runGit(args: readonly string[], options: { cwd?: string; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<GitResult> {
  return new Promise((resolvePromise, reject) => {
    execFile('git', [...args], {
      cwd: options.cwd,
      signal: options.signal,
      timeout: options.timeoutMs ?? GIT_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        GIT_NO_LAZY_FETCH: '1',
        GIT_OPTIONAL_LOCKS: '0',
        LC_ALL: 'C',
      },
    }, (error, stdout, stderr) => {
      if (error !== null) {
        const message = typeof stderr === 'string' && stderr.trim().length > 0
          ? stderr.trim()
          : error.message
        reject(Object.assign(new Error(message), { cause: error }))
        return
      }
      resolvePromise({ stdout: String(stdout), stderr: String(stderr) })
    })
  })
}

/** Resolve a path to its physical spelling when it exists, otherwise its absolute spelling. */
export async function canonicalPath(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch {
    return resolve(path)
  }
}

/** Resolve the repository top-level directory containing `path`, or null. */
export async function gitTopLevel(path: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const { stdout } = await runGit(['-C', path, 'rev-parse', '--show-toplevel'], { signal })
    const trimmed = stdout.trim()
    return trimmed.length === 0 ? null : canonicalPath(trimmed)
  } catch {
    return null
  }
}

/**
 * Discover repositories beneath workspace directory resources. A resource that
 * is itself in a repository contributes that repository; otherwise its direct
 * child directories are checked, one level deep.
 */
export async function discoverRepositories(resources: readonly string[], signal?: AbortSignal): Promise<{ repos: { root: string; name: string }[]; failures: RepoFailure[] }> {
  const roots = new Set<string>()
  const failures: RepoFailure[] = []
  for (const resource of resources) {
    signal?.throwIfAborted()
    const canonical = await canonicalPath(resource)
    signal?.throwIfAborted()
    if (await hasGitEntry(canonical)) {
      roots.add(canonical)
      continue
    }
    const top = await gitTopLevel(canonical, signal)
    signal?.throwIfAborted()
    if (top !== null) {
      roots.add(top)
      continue
    }
    let children: string[] = []
    try {
      const entries = await readdir(canonical, { withFileTypes: true })
      children = entries.filter(entry => entry.isDirectory()).map(entry => join(canonical, entry.name))
    } catch (error: unknown) {
      // A missing/unreadable workspace directory is not a repository; keep it
      // visible as a failure only when it looks like a configured resource.
      failures.push({ root: canonical, message: errorMessage(error) })
      continue
    }
    for (const child of children) {
      signal?.throwIfAborted()
      if (await hasGitEntry(child)) roots.add(child)
    }
  }
  const repos = [...roots].sort((left, right) => left.localeCompare(right)).map(root => ({ root, name: basename(root) }))
  return { repos, failures }
}

/** Parse `git worktree list --porcelain`. */
export function parseWorktreeList(output: string): GitWorktreeEntry[] {
  const entries: GitWorktreeEntry[] = []
  let current: Partial<GitWorktreeEntry> & { path?: string } = {}
  const flush = (): void => {
    if (current.path !== undefined) {
      entries.push({
        path: current.path,
        head: current.head ?? null,
        branch: current.branch ?? null,
        bare: current.bare ?? false,
        locked: current.locked ?? false,
        prunable: current.prunable ?? false,
        main: entries.length === 0,
      })
    }
    current = {}
  }
  for (const rawLine of output.split(/\r?\n/u)) {
    if (rawLine.length === 0) {
      flush()
      continue
    }
    const space = rawLine.indexOf(' ')
    const key = space === -1 ? rawLine : rawLine.slice(0, space)
    const value = space === -1 ? '' : rawLine.slice(space + 1)
    switch (key) {
      case 'worktree': current.path = value; break
      case 'HEAD': current.head = value; break
      case 'branch':
        current.branch = value.startsWith('refs/heads/') ? value.slice('refs/heads/'.length) : value
        break
      case 'bare': current.bare = true; break
      case 'locked': current.locked = true; break
      case 'prunable': current.prunable = true; break
      default: break
    }
  }
  flush()
  return entries
}

/** List registered worktrees for a repository root. */
export async function listGitWorktrees(repositoryRoot: string, signal?: AbortSignal): Promise<GitWorktreeEntry[]> {
  const { stdout } = await runGit(['-C', repositoryRoot, 'worktree', 'list', '--porcelain'], { signal })
  return parseWorktreeList(stdout)
}

/**
 * Inspect one linked worktree: missing state, dirty summary, last commit and
 * comparison against the main checkout's checked-out branch when possible.
 */
export async function inspectWorktree(entry: GitWorktreeEntry, baseBranch: string | null, signal?: AbortSignal): Promise<WorktreeInspection> {
  const missing = !(await isDirectory(entry.path))
  if (missing) {
    return { missing: true, dirty: null, error: null, lastCommitAt: null, baseBranch, ahead: null, behind: null, merged: null }
  }
  // The three read-only queries are independent; run them together per
  // worktree, and run worktrees together in the workspace builder.
  const dirtyTask: Promise<{ value: WorktreeDirtyStats | null; error: string | null }> = readDirtyStats(entry.path, signal).then(
    value => ({ value, error: null }),
    (cause: unknown) => {
      if (signal?.aborted === true) throw cause
      return { value: null, error: errorMessage(cause) }
    },
  )
  const logTask: Promise<number | null> = runGit(['-C', entry.path, 'log', '-1', '--format=%ct'], { signal }).then(
    ({ stdout }) => {
      const seconds = Number.parseInt(stdout.trim(), 10)
      return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null
    },
    (cause: unknown) => {
      if (signal?.aborted === true) throw cause
      // An unborn or unreadable HEAD is shown as an unknown commit time.
      return null
    },
  )
  const relationTask: Promise<{ ahead: number; behind: number } | null> = baseBranch === null
    ? Promise.resolve(null)
    : runGit(['-C', entry.path, 'rev-list', '--left-right', '--count', `refs/heads/${baseBranch}...HEAD`], { signal }).then(
        ({ stdout }) => {
          const [behindRaw, aheadRaw] = stdout.trim().split(/\s+/u)
          const behind = Number.parseInt(behindRaw ?? '', 10)
          const ahead = Number.parseInt(aheadRaw ?? '', 10)
          return Number.isFinite(behind) && Number.isFinite(ahead) ? { ahead, behind } : null
        },
        (cause: unknown) => {
          if (signal?.aborted === true) throw cause
          // No base branch or no common history: leave the comparison unknown.
          return null
        },
      )
  const [dirtyResult, lastCommitAt, relation] = await Promise.all([dirtyTask, logTask, relationTask])
  return {
    missing,
    dirty: dirtyResult.value,
    error: dirtyResult.error,
    lastCommitAt,
    baseBranch,
    ahead: relation?.ahead ?? null,
    behind: relation?.behind ?? null,
    merged: relation === null ? null : relation.ahead === 0,
  }
}

/** Read uncommitted tracked and untracked changes for a worktree. */
export async function readDirtyStats(worktreePath: string, signal?: AbortSignal): Promise<WorktreeDirtyStats> {
  const [status, diff] = await Promise.all([
    runGit(['-C', worktreePath, 'status', '--porcelain=v1', '-z', '--untracked-files=normal'], { signal }),
    runGit(['-C', worktreePath, 'diff', '--numstat', 'HEAD', '--'], { signal }).then(
      result => result,
      (error: unknown) => {
        if (signal?.aborted === true) throw error
        // An unborn HEAD has no diff base. Untracked/staged status is still a
        // reliable risk signal, so keep the file counts and report zero deltas.
        return null
      },
    ),
  ])
  const tokens = status.stdout.split('\0')
  let files = 0
  let untracked = 0
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token === undefined || token.length < 3) continue
    files += 1
    if (token.startsWith('??')) untracked += 1
    const x = token[0]
    const y = token[1]
    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') index += 1
  }
  let insertions = 0
  let deletions = 0
  if (diff !== null) {
    for (const line of diff.stdout.split(/\r?\n/u)) {
      if (line.length === 0) continue
      const [added, removed] = line.split('\t')
      const addedCount = Number.parseInt(added ?? '', 10)
      const removedCount = Number.parseInt(removed ?? '', 10)
      if (Number.isFinite(addedCount)) insertions += addedCount
      if (Number.isFinite(removedCount)) deletions += removedCount
    }
  }
  return { files, insertions, deletions, untracked }
}

/**
 * Remove a registered worktree only; the branch and commits are retained.
 * Force is used only after the caller obtained explicit consent for dirty
 * changes, so a checkout that becomes dirty after the check is refused by Git.
 */
export async function removeGitWorktree(repositoryRoot: string, worktreePath: string, signal?: AbortSignal, force = false): Promise<void> {
  await runGit(['-C', repositoryRoot, 'worktree', 'remove', ...force ? ['--force'] : [], worktreePath], { signal, timeoutMs: REMOVE_TIMEOUT_MS })
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isDirectory()
  } catch {
    return false
  }
}

async function hasGitEntry(directory: string): Promise<boolean> {
  try {
    await lstat(join(directory, '.git'))
    return true
  } catch {
    return false
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
