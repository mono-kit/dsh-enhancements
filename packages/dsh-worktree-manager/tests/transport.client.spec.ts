import { describe, expect, it, vi } from 'vitest'
import { WorktreeApiClient } from '../src/client/transport.ts'
import type { WorktreeRow } from '../src/types.ts'

function legacyRow(): Record<string, unknown> {
  return {
    path: '/repo/.agents/worktrees/feat-legacy',
    repositoryRoot: '/repo',
    repositoryName: 'repo',
    branch: 'feat-legacy',
    missing: false,
    locked: false,
    dirty: { files: 0, insertions: 0, deletions: 0, untracked: 0 },
    error: null,
    lastCommitAt: 1,
    baseBranch: 'main',
    ahead: 0,
    behind: 0,
    merged: false,
    holders: [],
    sessions: [],
    meta: { note: '', updatedAt: 0 },
  }
}

function clientReturning(payload: unknown): WorktreeApiClient {
  const fetcher = vi.fn(async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => payload,
  })) as unknown as (input: string, init?: RequestInit) => Promise<Response>
  return new WorktreeApiClient('', fetcher)
}

describe('worktree API client host compatibility', () => {
  it('fills the missing reservation field in a legacy list response', async () => {
    const row = legacyRow()
    const client = clientReturning({
      ok: true,
      value: {
        workspaceId: null,
        workspaceTitle: 'All workspaces',
        workspaces: [],
        repos: [],
        worktrees: [row],
        failedRepos: [],
        generatedAt: 1,
      },
    })
    const result = await client.list({})
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const normalized = result.value.worktrees[0] as WorktreeRow
    expect(normalized.reservation).toBeNull()
    expect((row as { reservation?: unknown }).reservation).toBeUndefined()
  })

  it('fills the missing reservation field in a legacy Session match', async () => {
    const client = clientReturning({
      ok: true,
      value: { sessionId: 'session-legacy', worktree: legacyRow() },
    })
    const result = await client.sessionWorktree({ sessionId: 'session-legacy' })
    expect(result.ok).toBe(true)
    if (!result.ok || result.value === null) return
    expect(result.value.worktree.reservation).toBeNull()
  })
})
