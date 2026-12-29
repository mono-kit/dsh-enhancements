/** Same-origin authenticated HTTP transport for the Subagent API. */

import type {
  SubagentApiResult,
  SubagentRow,
  SubagentSnapshot,
  SubagentStartForSessionRequest,
  SubagentRetryRequest,
} from '../types.ts'

export const API_PREFIX = '/plugins/monozx-subagent-manager/api'

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

interface SubagentApiLike {
  list(): Promise<SubagentApiResult<SubagentSnapshot>>
  start(request: SubagentStartForSessionRequest): Promise<SubagentApiResult<SubagentRow>>
  stop(id: string): Promise<SubagentApiResult<SubagentRow>>
  retry(id: string, request?: SubagentRetryRequest): Promise<SubagentApiResult<SubagentRow>>
  archive(id: string): Promise<SubagentApiResult<SubagentRow>>
}

/** Typed browser client for the Subagent operations. */
export class SubagentApiClient implements SubagentApiLike {
  constructor(
    private readonly baseUrl: string = typeof location === 'undefined' ? '' : location.origin,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  list(): Promise<SubagentApiResult<SubagentSnapshot>> {
    return this.post('list', {})
  }

  start(request: SubagentStartForSessionRequest): Promise<SubagentApiResult<SubagentRow>> {
    return this.post('start', request)
  }

  stop(id: string): Promise<SubagentApiResult<SubagentRow>> {
    return this.post('stop', { id })
  }

  retry(id: string, request: SubagentRetryRequest = {}): Promise<SubagentApiResult<SubagentRow>> {
    return this.post('retry', { id, ...request })
  }

  archive(id: string): Promise<SubagentApiResult<SubagentRow>> {
    return this.post('archive', { id })
  }

  private async post<T>(action: string, body: unknown, signal?: AbortSignal): Promise<SubagentApiResult<T>> {
    let response: Response
    try {
      response = await this.fetcher(`${this.baseUrl}${API_PREFIX}/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        ...(signal === undefined ? {} : { signal }),
      })
    } catch (error: unknown) {
      if (signal?.aborted === true) throw error
      return { ok: false, error: { code: 'network', message: error instanceof Error ? error.message : String(error) } }
    }
    if (!response.ok) {
      return {
        ok: false,
        error: {
          code: `http-${response.status}`,
          message: `HTTP ${response.status} ${response.statusText}`.trim(),
        },
      }
    }
    try {
      return await response.json() as SubagentApiResult<T>
    } catch (error: unknown) {
      return {
        ok: false,
        error: { code: 'invalid-response', message: error instanceof Error ? error.message : String(error) },
      }
    }
  }
}
