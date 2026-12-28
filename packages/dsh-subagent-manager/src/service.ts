/**
 * Subagent Host service.
 *
 * A Subagent is a native continuable subagent child plus one plugin-owned
 * SubagentRecord. Native subagent events own execution state; this service owns
 * the dispatch identity, optional worktree reservation/cwd and optional
 * Agent Teams task id. It also registers the `start_subagent` / `list_subagents`
 * agent tools and the owner-authenticated same-origin route for the Client.
 *
 * @upstream-gap subagent-worktree-dispatch
 */

import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Service } from '@deepseek-ai/cordis'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { SubagentManagerError } from './errors.ts'
import { buildSubagentPrompt } from './prompt.ts'
import { SubagentRecordStore } from './store.ts'
import type {
  SubagentListRequest,
  SubagentRecord,
  SubagentRecordStatus,
  SubagentRow,
  SubagentSnapshot,
  SubagentStartForSessionRequest,
  SubagentStartRequest,
  SubagentState,
  SubagentWorktreeOption,
} from './types.ts'

/** Authenticated same-origin route prefix used by the Client half. */
export const HTTP_ROUTE_PREFIX = '/plugins/monozx-subagent-manager/api'

/** Minimal structural Agent face used by this package. */
export interface SubagentAgent {
  readonly id: string
}

/** Native subagent activation input used here. */
export interface SubagentActivationInput {
  readonly provider: string
  readonly parent: SubagentAgent
  readonly childId: string
  readonly cwd?: string
  readonly name?: string
  readonly label?: string
  readonly agentPreset?: string
  readonly prompt: readonly { readonly type: 'text'; readonly text: string }[]
  readonly delivery: 'parent' | 'caller'
  readonly signal: AbortSignal
}

/** Result returned by the native subagent runtime for a local activation. */
export interface SubagentActivation {
  readonly childId: string
  readonly name: string
  readonly messageId?: string
}

interface SubagentProviderLike {
  readonly name: string
  readonly continuable?: true
  readonly inheritsParentContext?: boolean
  readonly capabilities?: { readonly agentPreset?: boolean }
}

export interface SubagentRuntimeLike {
  startActivation(request: SubagentActivationInput): Promise<SubagentActivation>
  getProvider?(name: string): SubagentProviderLike | undefined
}

export interface AgentsLike {
  get(id: string): SubagentAgent | undefined
  list?(): readonly SubagentAgent[]
}

interface WorktreeHolderLike {
  readonly sessionId: string
}

interface WorktreeRowLike {
  readonly path: string
  readonly branch: string | null
  readonly repositoryName: string
  readonly missing: boolean
  readonly locked: boolean
  readonly error: string | null
  readonly dirty: { readonly files: number } | null
  readonly ahead: number | null
  readonly behind: number | null
  readonly holders: readonly WorktreeHolderLike[]
  readonly reservation: unknown
}

export interface WorktreeManagerLike {
  list(request?: unknown, signal?: AbortSignal): Promise<{ readonly worktrees: readonly WorktreeRowLike[] }>
  place(request: {
    readonly path: string
    readonly owner: string
    readonly label?: string
    readonly sessionId: string
  }): Promise<{ readonly reservation: { readonly id: string; readonly path: string } }>
  releaseReservation(request: {
    readonly path: string
    readonly id: string
    readonly owner: string
  }): Promise<{ readonly released: boolean }>
}

interface TeamTaskLike {
  readonly id: string
  readonly revision: number
}

export interface AgentTeamsLike {
  isEnabled(caller: SubagentAgent): boolean
  createTask(caller: SubagentAgent, request: {
    readonly subject: string
    readonly description: string
  }, signal?: AbortSignal): Promise<TeamTaskLike>
}

interface SessionStateLike {
  readonly running?: boolean
  readonly pendingInput?: readonly string[]
}

export interface SessionControllerLike {
  state(request: { readonly sessionId: string }, signal: AbortSignal): Promise<SessionStateLike>
}

interface HostTools {
  register(tool: unknown): () => void
}

interface HostWebServer {
  register(route: {
    readonly kind: 'prefix'
    readonly path: string
    readonly auth: 'required'
    readonly handler: (
      req: IncomingMessage,
      res: ServerResponse,
      peer?: { readonly principal?: { readonly kind?: string } },
    ) => void | Promise<void>
  }): () => void
}

interface HostContext {
  readonly tools: HostTools
  readonly subagents: SubagentRuntimeLike
  readonly agents: AgentsLike
  readonly logger?: { warn(message: string): void }
  get(name: string): unknown
  on(event: string, listener: (...args: any[]) => unknown): () => void
  effect(register: () => (() => void | Promise<void>) | void, label?: string): () => void
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Stable Host Subagent API while this bundle is active. */
    subagentManager: SubagentManagerService
  }
}

/** Host service behind the Subagent tools, route and Client activity. */
export class SubagentManagerService extends Service {
  static inject = ['tools', 'subagents', 'agents']

  private readonly host: HostContext
  private readonly store: SubagentRecordStore

  constructor(ctx: Context) {
    super(ctx, 'subagentManager')
    this.host = ctx as unknown as HostContext
    this.store = new SubagentRecordStore(join(defaultSubagentManagerStateDirectory(), 'subagents.json'))
    const warning = this.store.getWarning()
    if (warning !== null) this.host.logger?.warn(warning)
  }

  protected [Service.init](): void {
    this.reconcileOrphans()
    this.host.effect(() => this.host.tools.register(this.startSubagentTool()), 'subagent: start_subagent tool')
    this.host.effect(() => this.host.tools.register(this.listSubagentsTool()), 'subagent: list_subagents tool')
    this.host.effect(() => this.host.on('subagent/start', (info: unknown) => this.handleSubagentEvent(info, 'start')),
      'subagent: native subagent start events')
    this.host.effect(() => this.host.on('subagent/end', (info: unknown) => this.handleSubagentEvent(info, 'end')),
      'subagent: native subagent end events')

    const webServer = this.host.get('webServer') as HostWebServer | undefined
    if (webServer !== undefined) {
      this.host.effect(() => webServer.register({
        kind: 'prefix',
        path: HTTP_ROUTE_PREFIX,
        auth: 'required',
        handler: (req, res, peer) => this.handleHttp(req, res, peer),
      }), 'subagent: authenticated HTTP API')
    }
  }

  /**
   * Start a Subagent for an explicit live Agent. Agent tools pass `exec.agent`;
   * the HTTP route resolves the Agent from `coordinatorSessionId`.
   */
  async startForAgent(
    parent: SubagentAgent,
    request: SubagentStartRequest,
    signal?: AbortSignal,
  ): Promise<SubagentRow> {
    const task = requiredText(request.task, 'task')
    const name = request.name === undefined ? `subagent-${randomUUID().slice(0, 8)}` : validateName(request.name)
    const title = request.title === undefined || request.title.trim().length === 0
      ? firstLine(task).slice(0, 80)
      : request.title.trim().slice(0, 80)
    const worktree = request.worktree === undefined || request.worktree.trim().length === 0
      ? null
      : request.worktree.trim()
    const agentPreset = request.agentPreset === undefined || request.agentPreset.trim().length === 0
      ? undefined
      : request.agentPreset.trim()
    const provider = this.resolveProvider(request.provider, agentPreset)
    const id = `subagent-${randomUUID()}`
    const childSessionId = `session-${randomUUID()}`
    const createdAt = Date.now()
    let record: SubagentRecord = {
      id,
      coordinatorSessionId: parent.id,
      childSessionId,
      name,
      title: title || name,
      task,
      worktreePath: worktree,
      taskId: null,
      provider,
      ...(agentPreset === undefined ? {} : { agentPreset }),
      status: 'starting',
      createdAt,
    }
    this.store.put(record)

    let reservation: { readonly id: string; readonly path: string } | null = null
    try {
      const worktreeManager = worktree === null
        ? undefined
        : this.host.get('worktreeManager') as WorktreeManagerLike | undefined
      if (worktree !== null) {
        if (worktreeManager === undefined) {
          throw new SubagentManagerError(
            'subagent-manager/worktree-unavailable',
            'start_subagent needs @monozx/dsh-worktree-manager to place a Subagent in a worktree',
          )
        }
        const placement = await worktreeManager.place({
          path: worktree,
          owner: id,
          label: title || name,
          sessionId: childSessionId,
        })
        reservation = placement.reservation
      }

      const agentTeams = this.host.get('agentTeams') as AgentTeamsLike | undefined
      if (request.trackTask !== false && agentTeams !== undefined && agentTeams.isEnabled(parent)) {
        try {
          const created = await agentTeams.createTask(parent, {
            subject: title || name,
            description: task,
          }, signal)
          record = this.updateRecord(id, { taskId: String(created.id) }) ?? record
        } catch (error) {
          this.host.logger?.warn(`subagent: could not create shared task: ${errorText(error)}`)
        }
      }

      const prompt = buildSubagentPrompt({
        dispatchId: record.id,
        name,
        coordinatorSessionId: parent.id,
        task,
        title: record.title,
        worktreePath: worktree,
        taskId: record.taskId,
      })
      const activation = await this.host.subagents.startActivation({
        provider,
        parent,
        childId: childSessionId,
        ...(worktree === null ? {} : { cwd: worktree }),
        name,
        label: record.title,
        ...(agentPreset === undefined ? {} : { agentPreset }),
        prompt: [{ type: 'text', text: prompt }],
        delivery: 'parent',
        signal: signal ?? new AbortController().signal,
      })
      const afterStart = this.store.get(id)
      if (afterStart !== undefined && afterStart.status === 'starting') {
        record = this.updateRecord(id, {
          status: 'running',
          startedAt: Date.now(),
          name: activation.name,
        }) ?? record
      } else if (afterStart !== undefined) {
        record = this.updateRecord(id, { name: activation.name }) ?? afterStart
      }
      return await this.toRow(this.store.get(id) ?? record, undefined)
    } catch (error) {
      if (reservation !== null) {
        const manager = this.host.get('worktreeManager') as WorktreeManagerLike | undefined
        try {
          await manager?.releaseReservation({
            path: reservation.path,
            id: reservation.id,
            owner: id,
          })
        } catch (releaseError) {
          this.host.logger?.warn(`subagent: could not release reservation: ${errorText(releaseError)}`)
        }
      }
      const message = errorText(error)
      const current = this.store.get(id)
      if (current !== undefined && (current.status === 'starting' || current.status === 'running')) {
        this.updateRecord(id, { status: 'failed', settledAt: Date.now(), error: message })
      }
      if (error instanceof SubagentManagerError) throw error
      throw new SubagentManagerError('subagent-manager/start-failed', message)
    }
  }

  /** Start a Subagent from the same-origin Client API using the coordinator's live Agent. */
  async start(request: SubagentStartForSessionRequest, signal?: AbortSignal): Promise<SubagentRow> {
    const coordinatorSessionId = requiredText(request.coordinatorSessionId, 'coordinatorSessionId')
    const parent = this.host.agents.get(coordinatorSessionId)
    if (parent === undefined) {
      throw new SubagentManagerError(
        'subagent-manager/coordinator-not-live',
        `coordinator session "${coordinatorSessionId}" has no live Agent`,
      )
    }
    return await this.startForAgent(parent, request, signal)
  }

  /** Read one Subagent by dispatch id. */
  async get(id: string, signal?: AbortSignal): Promise<SubagentRow | null> {
    const record = this.store.get(id)
    return record === undefined ? null : await this.toRow(record, signal)
  }

  /** List Subagent records and the idle worktrees available to a new Subagent. */
  async list(request: SubagentListRequest = {}, signal?: AbortSignal): Promise<SubagentSnapshot> {
    signal?.throwIfAborted()
    const records = this.store.all().filter(record =>
      request.coordinatorSessionId === undefined || record.coordinatorSessionId === request.coordinatorSessionId)
    const subagents = await Promise.all(records.map(record => this.toRow(record, signal)))
    let worktrees: SubagentWorktreeOption[] = []
    let worktreeManagerAvailable = false
    let worktreeError: string | undefined
    const manager = this.host.get('worktreeManager') as WorktreeManagerLike | undefined
    if (manager !== undefined) {
      worktreeManagerAvailable = true
      try {
        const inventory = await manager.list({}, signal)
        worktrees = inventory.worktrees.flatMap(row => {
          if (row.missing || row.locked || row.error !== null || row.holders.length > 0 || row.reservation !== null) {
            return []
          }
          return [{
            path: row.path,
            branch: row.branch,
            repositoryName: row.repositoryName,
            dirtyFiles: row.dirty?.files ?? 0,
            ahead: row.ahead,
            behind: row.behind,
          }]
        })
      } catch (error) {
        worktreeError = errorText(error)
      }
    }
    return {
      subagents,
      worktrees,
      worktreeManagerAvailable,
      ...(worktreeError === undefined ? {} : { worktreeError }),
      generatedAt: Date.now(),
    }
  }

  private resolveProvider(requested: string | undefined, agentPreset: string | undefined): string {
    const candidates = [requested, process.env.DSH_SUBAGENT_MANAGER_PROVIDER, 'spawn', 'fork']
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
    const seen = new Set<string>()
    for (const name of candidates) {
      if (seen.has(name)) continue
      seen.add(name)
      const getProvider = this.host.subagents.getProvider
      const provider = getProvider === undefined ? undefined : this.host.subagents.getProvider?.(name)
      if (getProvider !== undefined && provider === undefined) continue
      if (provider !== undefined) {
        if (provider.continuable !== true) continue
        if (agentPreset !== undefined && provider.capabilities?.agentPreset !== true) continue
      }
      return name
    }
    throw new SubagentManagerError(
      'subagent-manager/provider-unavailable',
      'start_subagent needs a registered continuable in-process subagent provider (for example "spawn")',
    )
  }

  private reconcileOrphans(): void {
    for (const record of this.store.all()) {
      if (record.status !== 'starting' && record.status !== 'running') continue
      if (this.host.agents.get(record.childSessionId) !== undefined) continue
      this.updateRecord(record.id, {
        status: 'canceled',
        settledAt: Date.now(),
        error: 'interrupted before the Subagent settled',
      })
    }
  }

  private handleSubagentEvent(input: unknown, kind: 'start' | 'end'): void {
    if (input === null || typeof input !== 'object') return
    const wrapper = input as { readonly info?: unknown; readonly id?: unknown; readonly childId?: unknown }
    const info = (wrapper.info !== undefined && wrapper.info !== null && typeof wrapper.info === 'object')
      ? wrapper.info as Record<string, unknown>
      : wrapper as Record<string, unknown>
    const childId = typeof info.id === 'string' ? info.id : typeof info.childId === 'string' ? info.childId : undefined
    if (childId === undefined) return
    const record = this.store.all().find(candidate => candidate.childSessionId === childId)
    if (record === undefined) return
    if (kind === 'start') {
      this.updateRecord(record.id, {
        status: 'running',
        startedAt: Date.now(),
        settledAt: undefined,
        error: undefined,
      })
      return
    }
    const stopReason = typeof info.stopReason === 'string' ? info.stopReason : 'error'
    const status: SubagentRecordStatus = stopReason === 'completed'
      ? 'done'
      : stopReason === 'aborted' ? 'canceled' : 'failed'
    this.updateRecord(record.id, {
      status,
      settledAt: Date.now(),
      ...(status === 'failed' ? { error: `Subagent stopped: ${stopReason}` } : {}),
    })
  }

  private updateRecord(id: string, patch: Partial<SubagentRecord>): SubagentRecord | undefined {
    const current = this.store.get(id)
    if (current === undefined) return undefined
    const next = { ...current } as Record<string, unknown>
    for (const [key, value] of Object.entries(patch)) {
      // Clearing an optional field must remove the key: DSH tool results are
      // validated as lossless JSON, where an explicit undefined is invalid.
      if (value === undefined) delete next[key]
      else next[key] = value
    }
    const record = next as unknown as SubagentRecord
    this.store.put(record)
    return record
  }

  private async toRow(record: SubagentRecord, signal?: AbortSignal): Promise<SubagentRow> {
    let state: SubagentState = record.status
    let pendingInput: readonly string[] = []
    if (record.status === 'starting' || record.status === 'running') {
      const controller = this.host.get('sessionController') as SessionControllerLike | undefined
      if (controller?.state !== undefined) {
        try {
          const live = await controller.state({ sessionId: record.childSessionId }, signal ?? new AbortController().signal)
          pendingInput = live.pendingInput ?? []
          state = pendingInput.length > 0 ? 'attention' : live.running === true ? 'running' : record.status
        } catch {
          // Native state is optional for the display; persisted state still renders.
        }
      }
    }
    return {
      ...record,
      state,
      active: state === 'starting' || state === 'running' || state === 'attention',
      ...(pendingInput.length === 0 ? {} : { pendingInput }),
    }
  }

  private async handleHttp(
    req: IncomingMessage,
    res: ServerResponse,
    peer?: { readonly principal?: { readonly kind?: string } },
  ): Promise<void> {
    try {
      if (peer?.principal?.kind !== 'owner') {
        respondJson(res, 403, { ok: false, error: { code: 'forbidden', message: 'subagent API requires the host owner' } })
        return
      }
      const url = new URL(req.url ?? '/', 'http://subagent.invalid')
      const action = url.pathname.slice(HTTP_ROUTE_PREFIX.length).replace(/^\/+/u, '')
      if (req.method !== 'POST') {
        respondJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'POST is required' } })
        return
      }
      const body = await readJsonObject(req)
      let value: unknown
      switch (action) {
        case 'list': {
          const coordinatorSessionId = optionalString(body.coordinatorSessionId, 'coordinatorSessionId')
          value = await this.list(coordinatorSessionId === undefined ? {} : { coordinatorSessionId })
          break
        }
        case 'start': {
          const coordinatorSessionId = requiredString(body.coordinatorSessionId, 'coordinatorSessionId')
          const task = requiredString(body.task, 'task')
          const title = optionalString(body.title, 'title')
          const name = optionalString(body.name, 'name')
          const worktree = optionalString(body.worktree, 'worktree')
          const agentPreset = optionalString(body.agentPreset, 'agentPreset')
          const trackTask = optionalBoolean(body.trackTask, 'trackTask')
          value = await this.start({
            coordinatorSessionId,
            task,
            ...(title === undefined ? {} : { title }),
            ...(name === undefined ? {} : { name }),
            ...(worktree === undefined ? {} : { worktree }),
            ...(agentPreset === undefined ? {} : { agentPreset }),
            ...(trackTask === undefined ? {} : { trackTask }),
          })
          break
        }
        default:
          respondJson(res, 404, { ok: false, error: { code: 'not-found', message: `unknown subagent API action: ${action}` } })
          return
      }
      respondJson(res, 200, { ok: true, value })
    } catch (error: unknown) {
      if (error instanceof SubagentManagerError) {
        respondJson(res, 200, {
          ok: false,
          error: { code: error.code, message: error.message, ...(error.details === undefined ? {} : { details: error.details }) },
        })
        return
      }
      if (error instanceof TypeError || error instanceof SyntaxError) {
        respondJson(res, 400, { ok: false, error: { code: 'invalid-argument', message: error.message } })
        return
      }
      this.host.logger?.warn(`subagent: HTTP API request failed: ${errorText(error)}`)
      respondJson(res, 500, { ok: false, error: { code: 'internal', message: errorText(error) } })
    }
  }

  private startSubagentTool(): unknown {
    const self = this
    return defineTool({
      name: 'start_subagent',
      description: 'Start a tracked Subagent on a native continuable subagent. Use it for a substantial independently verifiable task that should be tracked as a Subagent, optionally in an isolated existing worktree. Ordinary research or quick one-off delegation should use the native subagent tools instead. Returns a SubagentRecord; native completion notices and send_message handle follow-up.',
      parameters: {
        task: { type: 'string', required: true, description: 'Complete task brief delivered to the Subagent as its first message.' },
        title: { type: 'string', description: 'Optional short label for the Subagent and its shared task.' },
        name: { type: 'string', description: 'Optional native subagent name: lowercase letters, digits and hyphens, starting with a letter; defaults to subagent-<id>.' },
        worktree: { type: 'string', description: 'Optional existing idle worktree directory. The plugin reserves it and starts the Subagent with that cwd. Omit to inherit the coordinator project directory.' },
        agentPreset: { type: 'string', description: 'Optional independent Agent preset supported by the in-process subagent provider.' },
        trackTask: { type: 'boolean', description: 'Create an Agent Teams shared task when Team mode is enabled; defaults to true.' },
      },
      output: jsonOutput(),
      async execute(args, exec) {
        try {
          const caller = (exec as { agent?: SubagentAgent }).agent
          if (caller === undefined) {
            throw new SubagentManagerError('subagent-manager/invalid-argument', 'start_subagent requires a calling Agent')
          }
          const subagent = await self.startForAgent(caller, {
            task: args.task,
            ...(args.title === undefined ? {} : { title: args.title }),
            ...(args.name === undefined ? {} : { name: args.name }),
            ...(args.worktree === undefined ? {} : { worktree: args.worktree }),
            ...(args.agentPreset === undefined ? {} : { agentPreset: args.agentPreset }),
            ...(args.trackTask === undefined ? {} : { trackTask: args.trackTask }),
          }, (exec as { signal?: AbortSignal }).signal)
          return asJson({ ok: true, subagent })
        } catch (error: unknown) {
          return failureResult(error)
        }
      },
    })
  }

  private listSubagentsTool(): unknown {
    const self = this
    return defineTool({
      name: 'list_subagents',
      description: 'List SubagentRecords dispatched by this calling Session (the calling Agent identity), with their live Subagent state. The list includes the dispatch id, child session id, name, worktree and shared task; it does not include the conversation history.',
      parameters: {},
      output: jsonOutput(),
      async execute(_args, exec) {
        try {
          const caller = (exec as { agent?: SubagentAgent }).agent
          if (caller === undefined) {
            throw new SubagentManagerError('subagent-manager/invalid-argument', 'list_subagents requires a calling Agent')
          }
          const snapshot = await self.list({ coordinatorSessionId: caller.id }, (exec as { signal?: AbortSignal }).signal)
          return asJson({ ok: true, subagents: snapshot.subagents })
        } catch (error: unknown) {
          return failureResult(error)
        }
      },
    })
  }
}

/** Default local state directory: under the DSH home when known, otherwise `~/.dsh`. */
export function defaultSubagentManagerStateDirectory(): string {
  const override = process.env.DSH_SUBAGENT_MANAGER_STATE_DIR
  if (override !== undefined && override.length > 0) return override
  const profileDir = process.env.DSH_PROFILE_DIR
  const home = process.env.DSH_HOME
    ?? (profileDir !== undefined && profileDir.length > 0 ? dirname(dirname(profileDir)) : undefined)
    ?? join(homedir(), '.dsh')
  return join(home, 'subagent-manager')
}

function validateName(value: string): string {
  const name = value.trim()
  if (!/^[a-z][a-z0-9-]{0,31}$/u.test(name) || name === 'lead') {
    throw new SubagentManagerError(
      'subagent-manager/invalid-name',
      'Subagent name must start with a lowercase letter and contain only lowercase letters, digits and hyphens (1–32 characters); "lead" is reserved',
    )
  }
  return name
}

function requiredText(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new SubagentManagerError('subagent-manager/invalid-argument', `${name} must be a non-empty string`)
  }
  return value.trim()
}

function firstLine(value: string): string {
  return value.split(/\r?\n/u)[0]?.trim() ?? ''
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function asJson(value: unknown): any {
  // Tool results must be lossless JSON. A round trip also strips any optional
  // field that was left as an explicit undefined by a caller-supplied patch.
  return JSON.parse(JSON.stringify(value)) as unknown
}

function jsonOutput() {
  return {
    schema: { type: 'json' as const },
    render: (_args: unknown, value: unknown) => [{
      type: 'text' as const,
      text: JSON.stringify(value),
    }],
  }
}

function failureResult(error: unknown): any {
  if (error instanceof SubagentManagerError) {
    return asJson({
      ok: false,
      error: { code: error.code, message: error.message, ...(error.details === undefined ? {} : { details: error.details }) },
    })
  }
  return asJson({ ok: false, error: { code: 'internal', message: errorText(error) } })
}

async function readJsonObject(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
    bytes += buffer.length
    if (bytes > 1024 * 1024) throw new TypeError('request body exceeds 1 MiB')
    chunks.push(buffer)
  }
  if (bytes === 0) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TypeError('request body must be a JSON object')
  }
  return parsed as Record<string, unknown>
}

function requiredString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(`${name} must be a non-empty string`)
  return value
}

function optionalString(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  return value
}

function optionalBoolean(value: unknown, name: string): boolean | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw new TypeError(`${name} must be a boolean`)
  return value
}

function respondJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent) {
    res.destroy()
    return
  }
  const text = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  })
  res.end(text)
}

export default SubagentManagerService
