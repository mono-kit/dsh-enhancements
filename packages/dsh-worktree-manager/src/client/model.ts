/** Pure filters, counts and labels shared by the panel and its tests. */

import type { WorktreeListSnapshot, WorktreeRow, WorktreeStatus } from '../types.ts'
export type Translate = (key: string, values?: Record<string, string | number>) => string

export type WorktreeFilter = 'all' | 'active' | 'dirty' | 'missing'

/** Aggregate counts displayed in the panel header. */
export interface WorktreeCounts {
  total: number
  active: number
  dirty: number
  missing: number
}

/** Count rows by the panel's three risk dimensions. */
export function countWorktrees(rows: readonly WorktreeRow[]): WorktreeCounts {
  return {
    total: rows.length,
    active: rows.filter(row => row.holders.length > 0).length,
    dirty: rows.filter(row => row.dirty !== null && row.dirty.files > 0).length,
    missing: rows.filter(row => row.missing).length,
  }
}

/** Filter then order: in use first, then changed, then the rest; recent commits first within a group. */
export function orderedWorktrees(rows: readonly WorktreeRow[], filter: WorktreeFilter): WorktreeRow[] {
  const visible = rows.filter(row => {
    switch (filter) {
      case 'active': return row.holders.length > 0
      case 'dirty': return row.dirty !== null && row.dirty.files > 0
      case 'missing': return row.missing
      default: return true
    }
  })
  const rank = (row: WorktreeRow): number =>
    row.holders.length > 0 || row.reservation !== null ? 0 : row.dirty !== null && row.dirty.files > 0 ? 1 : 2
  return [...visible].sort((left, right) =>
    rank(left) - rank(right)
    || (right.lastCommitAt ?? -1) - (left.lastCommitAt ?? -1)
    || left.path.localeCompare(right.path))
}

/** Human-readable relative commit time with a compact absolute fallback. */
export function formatRelativeTime(at: number | null, t: Translate): string {
  if (at === null) return t('common.unknown')
  const delta = Date.now() - at
  if (delta < 0) return new Date(at).toLocaleString()
  const minutes = Math.floor(delta / 60_000)
  if (minutes < 1) return t('time.justNow')
  if (minutes < 60) return t('time.minutes', { n: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('time.hours', { n: hours })
  const days = Math.floor(hours / 24)
  if (days < 30) return t('time.days', { n: days })
  return new Date(at).toLocaleDateString()
}

/** Label for a fixed lifecycle status. */
export function statusLabel(status: WorktreeStatus | undefined, t: Translate): string {
  return status === undefined ? t('status.placeholder') : t(`status.${status}`)
}

/** Compact stats line for the header. */
export function statsLabel(counts: WorktreeCounts, t: Translate): string {
  return t('panel.stats', { total: counts.total, active: counts.active, dirty: counts.dirty })
}

/** Short changed-files summary shown in a row. */
export function dirtyLabel(row: WorktreeRow, t: Translate): string {
  if (row.missing) return t('row.missing')
  if (row.error !== null && row.dirty === null) return t('row.unknown')
  const dirty = row.dirty
  if (dirty === null) return t('row.unknown')
  if (dirty.files === 0) return t('row.clean')
  return t('row.changedFiles', { n: dirty.files })
}

/** Branch label used in headings and selectors. */
export function branchName(row: WorktreeRow, t: Translate): string {
  return row.branch ?? t('row.detached')
}

/** Summary of a snapshot's workspace and repo state for empty and error UI. */
export function snapshotIsNotGit(snapshot: WorktreeListSnapshot): boolean {
  return snapshot.repos.length === 0 && snapshot.failedRepos.length === 0
}
