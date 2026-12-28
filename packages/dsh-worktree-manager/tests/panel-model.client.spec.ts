import { afterEach, describe, expect, it, vi } from 'vitest'
import { en, format } from '../src/client/locales.ts'
import { countWorktrees, dirtyLabel, formatRelativeTime, orderedWorktrees, snapshotIsNotGit, statsLabel, statusLabel } from '../src/client/model.ts'
import { panelCss } from '../src/client/styles.ts'
import type { WorktreeRow } from '../src/types.ts'

function translate(key: string, values: Record<string, string | number> = {}): string {
  return format(en[key] ?? key, values)
}

function row(path: string, patch: Partial<WorktreeRow> = {}): WorktreeRow {
  return {
    path,
    repositoryRoot: '/repo',
    repositoryName: 'repo',
    branch: path.slice(1),
    missing: false,
    locked: false,
    dirty: { files: 0, insertions: 0, deletions: 0, untracked: 0 },
    error: null,
    lastCommitAt: 1,
    baseBranch: 'main',
    ahead: 0,
    behind: 0,
    merged: true,
    holders: [],
    sessions: [],
    reservation: null,
    meta: { note: '', updatedAt: 0 },
    ...patch,
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('worktree panel model', () => {
  it('uses DSH mask and raised-surface tokens for dialogs and custom select affordances', () => {
    expect(panelCss).not.toContain('--dsw-alias-bg-overlay')
    expect(panelCss).toContain('background: var(--dsw-alias-bg-mask-1')
    expect(panelCss).toContain('background: var(--dsw-alias-bg-layer-2)')
    expect(panelCss).toContain('appearance: none; -webkit-appearance: none;')
    expect(panelCss).toContain('padding-right: 30px')
    expect(panelCss).toContain('scrollbar-gutter: stable')
    expect(panelCss).not.toMatch(/\.wtm-filter\.is-active\s*\{[^}]*font-weight/isu)
    expect(panelCss).toContain('font-weight: 500; font-variant-numeric: tabular-nums;')
    expect(panelCss).toContain('height: 18px; line-height: 18px;')
    expect(panelCss).toContain('.wtm-empty-slot { padding-top: 24px; }')
  })

  it('orders in-use rows, then dirty rows, then the rest by recent commit', () => {
    const rows = [
      row('/clean-old', { lastCommitAt: 10 }),
      row('/clean-new', { lastCommitAt: 30 }),
      row('/dirty', { lastCommitAt: 20, dirty: { files: 2, insertions: 3, deletions: 1, untracked: 1 } }),
      row('/active', { lastCommitAt: 5, holders: [{ sessionId: 'session-a', title: null }] }),
    ]
    expect(orderedWorktrees(rows, 'all').map(item => item.path)).toEqual(['/active', '/dirty', '/clean-new', '/clean-old'])
    expect(orderedWorktrees(rows, 'dirty').map(item => item.path)).toEqual(['/dirty'])
    expect(orderedWorktrees(rows, 'active').map(item => item.path)).toEqual(['/active'])
  })

  it('counts usage, dirty state and missing registrations independently', () => {
    const rows = [
      row('/a', { holders: [{ sessionId: 's', title: null }], dirty: { files: 1, insertions: 1, deletions: 0, untracked: 0 } }),
      row('/b', { dirty: { files: 3, insertions: 0, deletions: 2, untracked: 1 } }),
      row('/c', { missing: true, dirty: null }),
    ]
    expect(countWorktrees(rows)).toEqual({ total: 3, active: 1, dirty: 2, missing: 1 })
    expect(statsLabel(countWorktrees(rows), translate)).toBe('3 worktrees · 1 in use · 2 changed')
  })

  it('formats relative time and dirty labels without inventing clean state for failures', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-28T05:00:00Z'))
    expect(formatRelativeTime(Date.now() - 20_000, translate)).toBe('just now')
    expect(formatRelativeTime(Date.now() - 5 * 60_000, translate)).toBe('5 min ago')
    expect(formatRelativeTime(null, translate)).toBe('Unknown')
    expect(dirtyLabel(row('/clean'), translate)).toBe('No changes')
    expect(dirtyLabel(row('/unknown', { error: 'git failed', dirty: null }), translate)).toBe('Cannot inspect changes')
    expect(dirtyLabel(row('/missing', { missing: true, dirty: null }), translate)).toBe('Missing')
    expect(statusLabel('in_progress', translate)).toBe('In progress')
    expect(statusLabel(undefined, translate)).toBe('No status')
  })

  it('recognizes a workspace without any Git repositories', () => {
    expect(snapshotIsNotGit({
      workspaceId: 'ws', workspaceTitle: 'W', workspaces: [], repos: [], worktrees: [], failedRepos: [], generatedAt: 0,
    })).toBe(true)
    expect(snapshotIsNotGit({
      workspaceId: 'ws', workspaceTitle: 'W', workspaces: [], repos: [{ root: '/repo', name: 'repo' }], worktrees: [], failedRepos: [], generatedAt: 0,
    })).toBe(false)
  })
})
