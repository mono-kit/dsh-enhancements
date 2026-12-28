import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { WorktreeInventoryWatcher } from '../src/watcher.ts'

const dirs: string[] = []

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

async function waitFor(check: () => boolean, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!check()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for watcher refresh')
    await new Promise(resolve => setTimeout(resolve, 25))
  }
}

describe('worktree inventory watcher', () => {
  it('invalidates and refreshes on worktree file and Git admin changes, then stops after close', async () => {
    const base = await mkdtemp(join(tmpdir(), 'wtm-watch-'))
    dirs.push(base)
    const repo = join(base, 'repo')
    const gitDir = join(repo, '.git')
    const worktreesDir = join(gitDir, 'worktrees')
    const adminDir = join(worktreesDir, 'wt')
    const headsDir = join(gitDir, 'refs', 'heads')
    const worktree = join(base, 'wt')
    await mkdir(adminDir, { recursive: true })
    await mkdir(headsDir, { recursive: true })
    await mkdir(worktree, { recursive: true })
    await writeFile(join(adminDir, 'commondir'), '../..\n')
    await writeFile(join(worktree, '.git'), `gitdir: ${adminDir}\n`)

    let invalidations = 0
    let refreshes = 0
    const watcher = new WorktreeInventoryWatcher({
      invalidate: () => { invalidations += 1 },
      refresh: async () => { refreshes += 1 },
      debounceMs: 30,
      minRefreshIntervalMs: 30,
    })
    await watcher.sync({ repos: [await realpath(repo)], worktrees: [await realpath(worktree)] })
    await new Promise(resolve => setTimeout(resolve, 60))

    await writeFile(join(worktree, 'dirty.txt'), 'changed\n')
    await waitFor(() => refreshes >= 1)
    expect(invalidations).toBeGreaterThanOrEqual(1)

    const beforeAdmin = refreshes
    await writeFile(join(gitDir, 'HEAD'), 'ref: refs/heads/next\n')
    await waitFor(() => refreshes > beforeAdmin)

    await watcher.close()
    const afterClose = refreshes
    await writeFile(join(worktree, 'dirty.txt'), 'changed again\n')
    await new Promise(resolve => setTimeout(resolve, 150))
    expect(refreshes).toBe(afterClose)
  })
})
