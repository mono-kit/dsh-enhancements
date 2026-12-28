/**
 * Shared types for the worktree manager's Host service, Remote API, tools and
 * Client surfaces. Every Remote-facing value is plain lossless JSON.
 */

/** Fixed lifecycle labels supported by the first version. */
export type WorktreeStatus = 'todo' | 'in_progress' | 'review' | 'done'

/** User-owned lightweight metadata for one worktree. */
export interface WorktreeMeta {
  /** Absent when the user has not chosen a status. */
  status?: WorktreeStatus
  /**
   * Logical owning worktree or checkout, independent of the Git base. Absent
   * when no parent was chosen; never derived from the repository layout.
   */
  parentPath?: string
  /** Single-line note, empty when cleared. */
  note: string
  /** Epoch milliseconds of the last metadata write; 0 for never written. */
  updatedAt: number
}

/** Partial metadata update; an omitted field stays unchanged, `null` clears the status. */
export interface WorktreeMetaRequest {
  /** Canonical worktree directory the metadata belongs to. */
  path: string
  /** New status, or null to clear it. */
  status?: WorktreeStatus | null
  /** Logical parent directory to set, or null to clear it. */
  parentPath?: string | null
  /** New single-line note; an empty string clears it. */
  note?: string
}

/**
 * A durable, time-limited assignment of one worktree to a Session that has not
 * entered it yet. While active it blocks other Sessions from entering and
 * blocks removal; the reserved Session's entry consumes it.
 */
export interface WorktreeReservation {
  /** Opaque reservation id used for release and diagnostics. */
  id: string
  /** Canonical linked-worktree root that is reserved. */
  path: string
  /** Caller-supplied identity of the reservation holder, such as a dispatch id. */
  owner: string
  /** Optional human-readable label for the owner or task. */
  label?: string
  /** The only Session allowed to enter while the reservation is active. */
  sessionId: string
  /** Epoch milliseconds when the reservation was created. */
  createdAt: number
  /** Epoch milliseconds after which the reservation is no longer active. */
  expiresAt: number
}

/** Request to reserve one idle, unreserved worktree for a future Session. */
export interface WorktreeReserveRequest {
  /** Worktree directory to reserve; canonicalized by the manager. */
  path: string
  /** Caller-supplied identity; re-reserving with the same owner and Session extends it. */
  owner: string
  /** Optional single-line human-readable label. */
  label?: string
  /** Session that will enter the worktree and consume the reservation. */
  sessionId: string
  /** Lifetime in milliseconds; defaults to five minutes and is capped at 24 hours. */
  ttlMs?: number
}

/** Request to release one reservation idempotently. */
export interface WorktreeReleaseRequest {
  /** Worktree directory the reservation belongs to. */
  path: string
  /** Reservation id returned by `reserve`. */
  id: string
  /** Owner that acquired the reservation. */
  owner: string
}

/** Result of releasing a reservation. A missing or expired reservation is not an error. */
export interface WorktreeReleaseResult {
  /** True when this call removed an active reservation. */
  released: boolean
}

/**
 * A placement assigns an existing idle worktree to a future Session and may
 * record its logical parent in the same call.
 */
export interface WorktreePlacementRequest extends WorktreeReserveRequest {
  /** Logical parent to set, or null to clear it; omitted leaves the current parent. */
  parentPath?: string | null
}

/** Result of placing an existing worktree for a future Session. */
export interface WorktreePlacement {
  /** The active reservation that now protects the assignment. */
  reservation: WorktreeReservation
  /** Worktree metadata after applying the requested parent, including status and note. */
  meta: WorktreeMeta
}

/** Working-tree change summary shown as risk in the panel. */
export interface WorktreeDirtyStats {
  /** Changed tracked and untracked file count. */
  files: number
  /** Inserted lines across tracked changes, excluding binary files. */
  insertions: number
  /** Deleted lines across tracked changes, excluding binary files. */
  deletions: number
  /** Untracked file count included in `files`. */
  untracked: number
}

/** One Session currently working inside a worktree. */
export interface WorktreeSessionRef {
  /** DSH Session identity. */
  sessionId: string
  /** Latest Session title, or null when no title is available. */
  title: string | null
  /** Whether the Session is live in this or another DSH process. */
  live: boolean
}

/** One live occupancy holder reported for a worktree. */
export interface WorktreeHolder {
  /** DSH Session identity holding the worktree lease. */
  sessionId: string
  /** Latest Session title, or null when no title is available. */
  title: string | null
}

/** One linked Git worktree and its manager metadata. */
export interface WorktreeRow {
  /** Canonical worktree directory; unique within the workspace. */
  path: string
  /** Main checkout directory of the repository that owns this worktree. */
  repositoryRoot: string
  /** Final path segment of the repository root, used as the group heading. */
  repositoryName: string
  /** Checked-out branch, or null for a detached HEAD. */
  branch: string | null
  /** Whether the registered checkout directory is missing on disk. */
  missing: boolean
  /** Whether Git reports the worktree registration as locked. */
  locked: boolean
  /** Change summary, or null when the checkout could not be inspected. */
  dirty: WorktreeDirtyStats | null
  /** Inspection failure for this row, or null when inspection succeeded. */
  error: string | null
  /** Last commit time in epoch milliseconds, or null when unavailable. */
  lastCommitAt: number | null
  /** Branch checked out in the repository's main worktree, when known. */
  baseBranch: string | null
  /** Commits on HEAD not reachable from `baseBranch`, when reliably computed. */
  ahead: number | null
  /** Commits on `baseBranch` not reachable from HEAD, when reliably computed. */
  behind: number | null
  /** Whether HEAD is an ancestor of `baseBranch`, when reliably computed. */
  merged: boolean | null
  /** Live Sessions currently holding a lease for this worktree. */
  holders: WorktreeHolder[]
  /** Sessions whose effective working directory lies inside this worktree. */
  sessions: WorktreeSessionRef[]
  /** Active reservation for a Session that has not entered yet, or null. */
  reservation: WorktreeReservation | null
  /** User-owned status and note for this worktree. */
  meta: WorktreeMeta
}

/** One selectable workspace summary. */
export interface WorkspaceSummary {
  /** Stable Workspace id. */
  id: string
  /** Display title. */
  title: string
}

/** One repository discovered under a workspace directory resource. */
export interface RepoSummary {
  /** Main checkout directory. */
  root: string
  /** Final path segment of the repository root. */
  name: string
}

/** A repository group that could not be listed. */
export interface RepoFailure {
  /** Directory resource or repository root that failed. */
  root: string
  /** Human-readable failure reason. */
  message: string
}

/** Request for a worktree inventory, optionally filtered to one workspace. */
export interface WorktreeListRequest {
  /** Workspace to inspect; omitted includes every configured workspace. */
  workspaceId?: string
  /** Bypass the short-lived inventory cache and rescan Git state. */
  fresh?: boolean
}

/** Complete inventory and workspace choices returned to the Client. */
export interface WorktreeListSnapshot {
  /** Workspace filter applied to this snapshot, or null when all workspaces are included. */
  workspaceId: string | null
  /** Display title of the inspected scope. */
  workspaceTitle: string
  /** All configured workspaces, for the selector. */
  workspaces: WorkspaceSummary[]
  /** Repositories discovered in the inspected scope, deduplicated by root. */
  repos: RepoSummary[]
  /** Worktrees in workspace, repository and Git registration order, deduplicated by path. */
  worktrees: WorktreeRow[]
  /** Repository groups that failed; other groups are still present. */
  failedRepos: RepoFailure[]
  /** Epoch milliseconds when this snapshot was produced. */
  generatedAt: number
}

/** Request to remove one linked worktree while keeping its branch and commits. */
export interface WorktreeRemoveRequest {
  /** Canonical worktree directory to remove. */
  path: string
  /** Repository root from the row; used to revalidate the registration under the gate. */
  repositoryRoot: string
  /** User has explicitly confirmed losing uncommitted changes. */
  confirmDirty?: boolean
}

/** Successful deletion result; branches and commits are always retained. */
export interface WorktreeRemoveResult {
  /** Removed worktree directory. */
  path: string
  /** Checked-out branch, or null for a detached HEAD. */
  branch: string | null
  /** Branches and commits are never removed by this operation. */
  branchRetained: true
  /** True when only the missing registration was cleaned up. */
  registrationOnly: boolean
}

/** Request for the worktree summary of one Session. */
export interface SessionWorktreeRequest {
  /** Session whose effective working directory is inspected. */
  sessionId: string
}

/** The worktree containing one Session's effective working directory. */
export interface SessionWorktreeMatch {
  /** Matching worktree row. */
  worktree: WorktreeRow
  /** The Session that was located. */
  sessionId: string
}

/** Structured details for `worktree-manager/occupied`. */
export interface WorktreeOccupiedDetails {
  /** Worktree that could not be removed. */
  path: string
  /** Sessions currently holding a live lease. */
  holders: WorktreeHolder[]
}

/** Structured details for `worktree-manager/reserved`. */
export interface WorktreeReservedDetails {
  /** Worktree whose reservation blocked the operation. */
  path: string
  /** The active reservation. */
  reservation: WorktreeReservation
}

/** Structured details for `worktree-manager/dirty`. */
export interface WorktreeDirtyDetails {
  /** Worktree that could not be removed. */
  path: string
  /** Uncommitted change summary that needs confirmation. */
  dirty: WorktreeDirtyStats
}

/** Structured details for `worktree-manager/command-failed`. */
export interface WorktreeCommandDetails {
  /** Path associated with the failed command, when any. */
  path?: string
  /** Diagnostic command failure. */
  message: string
}
