/**
 * Shared Subagent types. Every API-facing value is plain JSON so the Host
 * service, agent tools, same-origin Client route and tests share one shape.
 */

/** Persisted lifecycle of one SubagentRecord, updated from native subagent events. */
export type SubagentRecordStatus = 'starting' | 'running' | 'done' | 'failed' | 'canceled'

/** Plugin-owned task state for one dispatch; it does not depend on Agent Teams being enabled. */
export type SubagentTaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'canceled'

/** How a coordinator asks for a Subagent to stop. */
export type SubagentStopMode = 'interrupt' | 'cancel'

/**
 * Live state shown to a Client. `attention` is derived from the native
 * Session's pending approval/question input and is not persisted.
 */
export type SubagentState = 'starting' | 'running' | 'attention' | 'done' | 'failed' | 'canceled'

/**
 * The durable fact that makes a native subagent a tracked Subagent: which
 * coordinator dispatched it, which child session it is, which worktree and
 * shared task are attached, and the last native lifecycle state.
 */
export interface SubagentRecord {
  /** Dispatch identity. Also the worktree reservation owner. */
  readonly id: string
  /** Root or descendant Session whose Agent called `start_subagent`. */
  readonly coordinatorSessionId: string
  /** Reserved Session identity of the native subagent child. */
  readonly childSessionId: string
  /** Addressable subagent name returned by the runtime. */
  readonly name: string
  /** Short task label used for the subagent catalog and shared task subject. */
  readonly title: string
  /** The complete task brief passed to the Subagent. */
  readonly task: string
  /** Assigned existing worktree directory, or null when the Subagent inherits its parent's directory. */
  readonly worktreePath: string | null
  /** Agent Teams shared task id created for this dispatch, or null when absent. */
  readonly taskId: string | null
  /** Native in-process subagent provider used for the activation. */
  readonly provider: string
  /** Optional independent Agent preset passed to the native subagent runtime. */
  readonly agentPreset?: string
  /** Persisted last known lifecycle state. */
  readonly status: SubagentRecordStatus
  /**
   * Plugin-owned task state, updated from native events and independent of
   * Agent Teams. When an Agent Teams task exists, it is kept in sync with this
   * value on a best-effort basis.
   */
  readonly taskStatus?: SubagentTaskStatus
  /** Epoch milliseconds when the SubagentRecord was created. */
  readonly createdAt: number
  /** Epoch milliseconds when the latest subagent activation started. */
  readonly startedAt?: number
  /** Epoch milliseconds when the latest activation settled. */
  readonly settledAt?: number
  /** Last start error or non-completed stop reason. */
  readonly error?: string
  /** Native stop reason from the last settled activation. */
  readonly stopReason?: string
  /** Last complete assistant output summary (bounded) captured on settlement. */
  readonly resultSummary?: string
  /** Prior dispatch id when this record was created by retry_subagent. */
  readonly retryOf?: string
  /** Attempt number within a retry chain; defaults to 1. */
  readonly attempt?: number
  /** Epoch milliseconds when the record was archived out of the list views. */
  readonly archivedAt?: number
}

/** One Subagent as returned by the Host API and agent tools. */
export interface SubagentRow extends SubagentRecord {
  /** Required task state derived from the record or its persisted lifecycle. */
  readonly taskStatus: SubagentTaskStatus
  /** Live display state: persisted state plus native pending-input attention. */
  readonly state: SubagentState
  /** True for starting, running or attention Subagents. */
  readonly active: boolean
  /** Native pending input kinds while the Subagent needs a person. */
  readonly pendingInput?: readonly string[]
}

/** Request fields accepted by `start_subagent` (the coordinator comes from the calling Agent). */
export interface SubagentStartRequest {
  /** Complete task brief delivered as the child's first message. */
  task: string
  /** Optional short label; defaults to the first line of the task, truncated. */
  title?: string
  /** Optional native subagent name; defaults to a generated `subagent-*` name. */
  name?: string
  /** Optional existing idle worktree reserved for the child before it starts. */
  worktree?: string
  /** Optional independent Agent preset; requires a provider with `agentPreset` support. */
  agentPreset?: string
  /** Create and reference an Agent Teams task when Team mode is enabled; defaults to true. */
  trackTask?: boolean
  /** Programmatic override of the in-process subagent provider; not exposed to the model or Client. */
  provider?: string
  /** Internal retry linkage; set by retry_subagent rather than the model-facing start schema. */
  retryOf?: string
  /** Internal attempt number within a retry chain. */
  attempt?: number
}

/** Same start request plus the Session whose Agent dispatches the Subagent. */
export interface SubagentStartForSessionRequest extends SubagentStartRequest {
  /** Live coordinator Session identity. */
  coordinatorSessionId: string
}

/** Request for the Subagent snapshot; optionally scoped to one coordinator Session. */
export interface SubagentListRequest {
  /** Coordinator Session to include; omitted returns every Subagent on this Host. */
  coordinatorSessionId?: string
  /** Include archived records (hidden from list_subagents and the Client by default). */
  includeArchived?: boolean
}

/** Options accepted when retrying a settled SubagentRecord. */
export interface SubagentRetryRequest {
  /** Replacement idle worktree; an empty string clears worktree placement for the retry. */
  worktree?: string
  /** Optional explicit name for the new native child. */
  name?: string
}

/** One idle worktree offered by the New Subagent dialog. */
export interface SubagentWorktreeOption {
  /** Worktree directory passed back as `worktree`. */
  readonly path: string
  /** Checked-out branch, or null for a detached HEAD. */
  readonly branch: string | null
  /** Repository display name. */
  readonly repositoryName: string
  /** Count of uncommitted changes reported by the worktree manager. */
  readonly dirtyFiles: number
  /** Commits ahead of the worktree manager's base branch, when known. */
  readonly ahead: number | null
  /** Commits behind the worktree manager's base branch, when known. */
  readonly behind: number | null
}

/** Complete snapshot used by the Client surfaces and `list_subagents`. */
export interface SubagentSnapshot {
  /** Subagents ordered by creation time (oldest first). */
  readonly subagents: readonly SubagentRow[]
  /** Idle, unreserved, non-missing worktrees available to a new Subagent. */
  readonly worktrees: readonly SubagentWorktreeOption[]
  /** Whether dsh-worktree-manager is mounted and answered the inventory request. */
  readonly worktreeManagerAvailable: boolean
  /** Worktree inventory failure message when the manager is mounted but listing failed. */
  readonly worktreeError?: string
  /** Epoch milliseconds when the snapshot was produced. */
  readonly generatedAt: number
}

/** Structured Subagent API failure. */
export interface SubagentManagerErrorShape {
  readonly code: string
  readonly message: string
  readonly details?: unknown
}

/** Result union returned by the same-origin Client API methods. */
export type SubagentApiResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: SubagentManagerErrorShape }
