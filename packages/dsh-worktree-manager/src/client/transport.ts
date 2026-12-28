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

/** Typed browser client for the four worktree manager operations. */
export class WorktreeApiClient {
  constructor(
    private readonly baseUrl: string = typeof location === 'undefined' ? '' : location.origin,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  list(request: WorktreeListRequest, signal?: AbortSignal): Promise<ApiResult<WorktreeListSnapshot>> {
    return this.post('list', request, signal)
  }

  updateMeta(request: WorktreeMetaRequest, signal?: AbortSignal): Promise<ApiResult<WorktreeMeta>> {
    return this.post('meta', request, signal)
  }

  remove(request: WorktreeRemoveRequest, signal?: AbortSignal): Promise<ApiResult<WorktreeRemoveResult>> {
    return this.post('remove', request, signal)
  }

  sessionWorktree(request: SessionWorktreeRequest, signal?: AbortSignal): Promise<ApiResult<SessionWorktreeMatch | null>> {
    return this.post('session', request, signal)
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
