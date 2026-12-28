/** Same-origin authenticated HTTP transport for the worktree manager API. */

import type {
  SessionWorktreeMatch,
  SessionWorktreeRequest,
  WorktreeListRequest,
  WorktreeListSnapshot,
  WorktreeMeta,
  WorktreeMetaRequest,
  WorktreeRemoveRequest,
  WorktreeRemoveResult,
  WorktreeRow,
} from '../types.ts'

export const API_PREFIX = '/plugins/monozx-worktree-manager/api'

/** One structured API failure. */
export interface ApiError {
  readonly code: string
  readonly message: string
  readonly details?: unknown
}

/** Result union returned by every unary API method. */
export type ApiResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: ApiError }

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

/**
 * Fill fields added after a Host bundle may have been loaded. The browser can
 * receive a newer Client bundle than the Host process that is still running
 * (for example after a local rebuild), so absence of a newer field must not
 * break rendering.
 */
function withRowDefaults(row: WorktreeRow): WorktreeRow {
  return row.reservation === undefined ? { ...row, reservation: null } : row
}

function withSnapshotDefaults(snapshot: WorktreeListSnapshot): WorktreeListSnapshot {
  return {
    ...snapshot,
    worktrees: snapshot.worktrees.map(withRowDefaults),
  }
}

/** Typed browser client for the four worktree manager operations. */
export class WorktreeApiClient {
  constructor(
    private readonly baseUrl: string = typeof location === 'undefined' ? '' : location.origin,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async list(request: WorktreeListRequest, signal?: AbortSignal): Promise<ApiResult<WorktreeListSnapshot>> {
    const result = await this.post<WorktreeListSnapshot>('list', request, signal)
    return result.ok ? { ok: true, value: withSnapshotDefaults(result.value) } : result
  }

  updateMeta(request: WorktreeMetaRequest, signal?: AbortSignal): Promise<ApiResult<WorktreeMeta>> {
    return this.post('meta', request, signal)
  }

  remove(request: WorktreeRemoveRequest, signal?: AbortSignal): Promise<ApiResult<WorktreeRemoveResult>> {
    return this.post('remove', request, signal)
  }

  async sessionWorktree(request: SessionWorktreeRequest, signal?: AbortSignal): Promise<ApiResult<SessionWorktreeMatch | null>> {
    const result = await this.post<SessionWorktreeMatch | null>('session', request, signal)
    if (!result.ok || result.value === null) return result
    return { ok: true, value: { ...result.value, worktree: withRowDefaults(result.value.worktree) } }
  }

  /**
   * Subscribe to Host inventory-change signals over the authenticated same-origin
   * SSE route. EventSource reconnects automatically after a Host or plugin reload.
   */
  subscribeInventory(listener: () => void): () => void {
    if (typeof EventSource === 'undefined') return () => {}
    const source = new EventSource(`${this.baseUrl}${API_PREFIX}/events`)
    source.addEventListener('inventory', listener)
    return () => {
      source.removeEventListener('inventory', listener)
      source.close()
    }
  }

  private async post<T>(action: string, body: unknown, signal?: AbortSignal): Promise<ApiResult<T>> {
    let response: Response
    try {
      response = await this.fetcher(`${this.baseUrl}${API_PREFIX}/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        ...signal === undefined ? {} : { signal },
      })
    } catch (error: unknown) {
      if (signal?.aborted === true) throw error
      return {
        ok: false,
        error: { code: 'network', message: error instanceof Error ? error.message : String(error) },
      }
    }
    if (!response.ok) {
      return {
        ok: false,
        error: { code: `http-${response.status}`, message: `HTTP ${response.status} ${response.statusText}`.trim() },
      }
    }
    try {
      return await response.json() as ApiResult<T>
    } catch (error: unknown) {
      return {
        ok: false,
        error: { code: 'invalid-response', message: error instanceof Error ? error.message : String(error) },
      }
    }
  }
}
