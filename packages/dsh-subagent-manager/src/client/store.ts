/** Client-side Subagent snapshot store and the shared New Subagent dialog controller. */

import type {
  SubagentApiResult,
  SubagentRow,
  SubagentSnapshot,
  SubagentStartForSessionRequest,
  SubagentWorktreeOption,
} from '../types.ts'

interface SubagentApiLike {
  list(): Promise<SubagentApiResult<SubagentSnapshot>>
  start(request: SubagentStartForSessionRequest): Promise<SubagentApiResult<SubagentRow>>
}

/** Snapshot read by the sidebar badge, activity observer and dialog. */
export interface SubagentClientSnapshot {
  readonly subagents: readonly SubagentRow[]
  readonly worktrees: readonly SubagentWorktreeOption[]
  readonly worktreeManagerAvailable: boolean
  readonly worktreeError?: string
  readonly generatedAt: number
  readonly loaded: boolean
  readonly error: string | null
}

const EMPTY: SubagentClientSnapshot = {
  subagents: [],
  worktrees: [],
  worktreeManagerAvailable: false,
  generatedAt: 0,
  loaded: false,
  error: null,
}

/**
 * Polling store shared by every Client surface. Polling keeps native
 * `pendingInput` changes visible without teaching the Client about Host
 * internals; window focus refreshes immediately. Timers stop when the last
 * subscriber leaves and the store is disposed with its plugin fiber.
 */
export class SubagentClientStore {
  private state: SubagentClientSnapshot = EMPTY
  private readonly listeners = new Set<() => void>()
  private refreshing: Promise<void> | undefined
  private timer: ReturnType<typeof setInterval> | undefined
  private focusListener: (() => void) | undefined
  private started = false

  constructor(
    private readonly api: SubagentApiLike,
    private readonly intervalMs = 4_000,
  ) {}

  /** Stable snapshot for external-store React subscriptions. */
  readonly getSnapshot = (): SubagentClientSnapshot => this.state

  /** Subscribe to snapshot replacements; the first subscriber starts polling. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    this.start()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) this.stop()
    }
  }

  /** Read the Host snapshot immediately; concurrent refreshes share one request. */
  refresh(): Promise<void> {
    if (this.refreshing !== undefined) return this.refreshing
    const run = this.api.list().then((result) => {
      if (result.ok) {
        this.state = {
          subagents: result.value.subagents,
          worktrees: result.value.worktrees,
          worktreeManagerAvailable: result.value.worktreeManagerAvailable,
          ...(result.value.worktreeError === undefined ? {} : { worktreeError: result.value.worktreeError }),
          generatedAt: result.value.generatedAt,
          loaded: true,
          error: null,
        }
      } else {
        this.state = { ...this.state, loaded: true, error: result.error.message }
      }
      this.emit()
    }).catch((error: unknown) => {
      this.state = {
        ...this.state,
        loaded: true,
        error: error instanceof Error ? error.message : String(error),
      }
      this.emit()
    }).finally(() => {
      this.refreshing = undefined
    })
    this.refreshing = run
    return run
  }

  /** Ask the Host to start a Subagent and refresh the snapshot after acceptance. */
  async startSubagent(request: SubagentStartForSessionRequest): Promise<SubagentApiResult<SubagentRow>> {
    const result = await this.api.start(request)
    if (result.ok) {
      await this.refresh()
    } else {
      this.state = { ...this.state, error: result.error.message }
      this.emit()
    }
    return result
  }

  /** Stop timers and listeners; call from the plugin's effect disposer. */
  dispose(): void {
    this.listeners.clear()
    this.stop()
    this.state = EMPTY
  }

  private start(): void {
    if (this.started) return
    this.started = true
    void this.refresh()
    this.timer = setInterval(() => { void this.refresh() }, this.intervalMs)
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this.focusListener = () => { void this.refresh() }
      window.addEventListener('focus', this.focusListener)
    }
  }

  private stop(): void {
    if (!this.started) return
    this.started = false
    if (this.timer !== undefined) {
      clearInterval(this.timer)
      this.timer = undefined
    }
    if (this.focusListener !== undefined && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('focus', this.focusListener)
      this.focusListener = undefined
    }
  }

  private emit(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener()
      } catch {
        // A single failed subscriber must not break the shared store.
      }
    }
  }
}

/** State of the New Subagent overlay; opened by sidebar and composer triggers. */
export interface NewSubagentDialogState {
  readonly coordinatorSessionId: string
  readonly coordinatorTitle?: string
}

/** Shared, framework-agnostic open/close state for a single New Subagent dialog. */
export class SubagentDialogController {
  private state: NewSubagentDialogState | null = null
  private readonly listeners = new Set<() => void>()

  readonly getSnapshot = (): NewSubagentDialogState | null => this.state

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  open(request: NewSubagentDialogState): void {
    this.state = request
    this.emit()
  }

  close(): void {
    if (this.state === null) return
    this.state = null
    this.emit()
  }

  private emit(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener()
      } catch {
        // The dialog state must survive a failed subscriber.
      }
    }
  }
}
