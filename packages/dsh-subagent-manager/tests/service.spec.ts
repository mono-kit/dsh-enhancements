import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import SubagentManagerService, { defaultSubagentManagerStateDirectory } from '../src/service.ts'
import type {
  SubagentActivation,
  SubagentAgent,
  SubagentActivationInput,
} from '../src/service.ts'
import { SubagentRecordStore } from '../src/store.ts'
import { buildSubagentPrompt } from '../src/prompt.ts'
import type { SubagentRow, SubagentStartRequest } from '../src/types.ts'

interface WorktreeRowLike {
  path: string
  branch: string | null
  repositoryName: string
  missing: boolean
  locked: boolean
  error: string | null
  dirty: { files: number } | null
  ahead: number | null
  behind: number | null
  holders: { sessionId: string }[]
  reservation: unknown
}

function worktreeRow(path: string, patch: Partial<WorktreeRowLike> = {}): WorktreeRowLike {
  return {
    path,
    branch: 'feat-subagent',
    repositoryName: 'repo',
    missing: false,
    locked: false,
    error: null,
    dirty: { files: 0 },
    ahead: 1,
    behind: 0,
    holders: [],
    reservation: null,
    ...patch,
  }
}

interface Tool {
  execute(args: Record<string, unknown>, exec: { agent?: SubagentAgent; signal: AbortSignal }): Promise<Record<string, any>>
}

interface HarnessOptions {
  readonly withoutWorktreeManager?: boolean
  readonly worktrees?: WorktreeRowLike[]
  readonly placeError?: Error
  readonly start?: (spec: SubagentActivationInput) => Promise<SubagentActivation>
  readonly teamEnabled?: boolean
  readonly withoutAgentTeams?: boolean
  readonly withoutSessionController?: boolean
  readonly sessionStates?: Record<string, { running?: boolean; pendingInput?: string[] }>
}

async function harness(options: HarnessOptions = {}) {
  const temp = await mkdtemp(join(tmpdir(), 'dsh-subagent-'))
  const previous = process.env.DSH_SUBAGENT_MANAGER_STATE_DIR
  const stateDir = join(temp, 'state')
  process.env.DSH_SUBAGENT_MANAGER_STATE_DIR = stateDir
  const ctx = new Context()
  const tools = new Map<string, Tool>()
  const activations: SubagentActivationInput[] = []
  const placed: Array<Record<string, unknown>> = []
  const released: Array<Record<string, unknown>> = []
  const tasks: Array<{ caller: SubagentAgent; request: { subject: string; description: string } }> = []
  interface TestTask { id: string; revision: number; status: 'pending' | 'in_progress' | 'completed' | 'deleted'; ownerId?: string }
  const teamTasks = new Map<string, TestTask>()
  const teamMutations: Array<{ taskId: string; action: string; owner?: string }> = []
  const disposals = new Map<string, ReturnType<typeof vi.fn>>()
  const interrupt = vi.fn()
  let taskSequence = 0
  const agents = new Map<string, SubagentAgent>()
  const coordinator: SubagentAgent = { id: 'session-coordinator' }
  agents.set(coordinator.id, coordinator)
  const sessionStates = options.sessionStates ?? {}
  const worktrees = options.worktrees ?? [
    worktreeRow('/wt/idle'),
    worktreeRow('/wt/occupied', { holders: [{ sessionId: 'other-session' }] }),
    worktreeRow('/wt/reserved', { reservation: { id: 'res-other' } }),
  ]

  ctx.provide('tools', {
    register: (tool: Tool & { name: string }) => {
      tools.set(tool.name, tool)
      return () => { tools.delete(tool.name) }
    },
  })
  ctx.provide('agents', {
    get: (id: string) => agents.get(id),
    list: () => [...agents.values()],
  })
  const start = options.start ?? (async (spec: SubagentActivationInput) => {
    const child = { id: spec.childId }
    agents.set(child.id, child)
    const dispose = vi.fn(async () => { agents.delete(spec.childId) })
    disposals.set(spec.childId, dispose)
    return { childId: spec.childId, name: spec.name ?? 'subagent', messageId: 'msg-1', dispose }
  })
  ctx.provide('subagents', {
    startActivation: vi.fn(async (spec: SubagentActivationInput) => {
      activations.push(spec)
      return await start(spec)
    }),
    // A method that reads `this`, like the real SubagentRuntime; detached
    // calls fail with "reading 'providers'".
    interrupt,
    getProvider(this: { readonly marker?: never }, name: string) {
      void this
      return name === 'spawn'
        ? { name: 'spawn', continuable: true as const, inheritsParentContext: false, capabilities: { agentPreset: true } }
        : name === 'fork'
          ? { name: 'fork', continuable: true as const, inheritsParentContext: true, capabilities: { agentPreset: true } }
          : undefined
    },
  })
  if (options.withoutWorktreeManager !== true) {
    ctx.provide('worktreeManager', {
      list: vi.fn(async () => ({ worktrees })),
      place: vi.fn(async (request: Record<string, unknown>) => {
        placed.push(request)
        if (options.placeError !== undefined) throw options.placeError
        return { reservation: { id: 'res-1', path: String(request.path) } }
      }),
      releaseReservation: vi.fn(async (request: Record<string, unknown>) => {
        released.push(request)
        return { released: true }
      }),
    })
  }
  if (options.withoutAgentTeams !== true) {
    ctx.provide('agentTeams', {
      isEnabled: () => options.teamEnabled === true,
      createTask: vi.fn(async (caller: SubagentAgent, request: { subject: string; description: string }) => {
        tasks.push({ caller, request })
        const id = `task-${++taskSequence}`
        const task: TestTask = { id, revision: 1, status: 'pending' }
        teamTasks.set(id, task)
        return { ...task }
      }),
      getTask: vi.fn((_caller: SubagentAgent, id: string) => {
        const task = teamTasks.get(id)
        if (task === undefined) throw new Error(`unknown task ${id}`)
        return { ...task }
      }),
      updateTask: vi.fn(async (_caller: SubagentAgent, request: {
        taskId: string
        expectedRevision: number
        action: 'reassign' | 'complete' | 'release' | 'reopen' | 'delete'
        owner?: string
      }) => {
        teamMutations.push({ taskId: request.taskId, action: request.action, ...(request.owner === undefined ? {} : { owner: request.owner }) })
        const current = teamTasks.get(request.taskId)
        if (current === undefined) throw new Error(`unknown task ${request.taskId}`)
        if (current.revision !== request.expectedRevision) throw new Error('stale team task revision')
        if (current.status === 'deleted') throw new Error('team task is deleted')
        const next: TestTask = { ...current, revision: current.revision + 1 }
        switch (request.action) {
          case 'reassign':
            next.status = 'in_progress'
            if (request.owner !== undefined) next.ownerId = request.owner
            break
          case 'complete':
            if (current.status !== 'in_progress') throw new Error('complete requires an in-progress task')
            next.status = 'completed'
            break
          case 'reopen':
            if (current.status !== 'completed') throw new Error('reopen requires a completed task')
            next.status = 'pending'
            delete next.ownerId
            break
          case 'release':
            next.status = 'pending'
            delete next.ownerId
            break
          case 'delete':
            next.status = 'deleted'
            delete next.ownerId
            break
        }
        teamTasks.set(request.taskId, next)
        return { ...next }
      }),
    })
  }
  if (options.withoutSessionController !== true) {
    ctx.provide('sessionController', {
      state: vi.fn(async ({ sessionId }: { sessionId: string }) => sessionStates[sessionId] ?? { running: false, pendingInput: [] }),
    })
  }
  const fiber = await ctx.plugin(SubagentManagerService)
  const service = ctx.get('subagentManager') as SubagentManagerService
  return {
    ctx,
    fiber,
    service,
    tools,
    coordinator,
    agents,
    activations,
    placed,
    released,
    tasks,
    teamTasks,
    teamMutations,
    disposals,
    interrupt,
    sessionStates,
    stateDir,
    async dispose() {
      await fiber.dispose()
      if (previous === undefined) delete process.env.DSH_SUBAGENT_MANAGER_STATE_DIR
      else process.env.DSH_SUBAGENT_MANAGER_STATE_DIR = previous
      await rm(temp, { recursive: true, force: true })
    },
  }
}

const signal = () => new AbortController().signal

async function flushTasks(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('SubagentManagerService startup', () => {
  it('starts a tracked native subagent in a reserved worktree and persists its record', async () => {
    const h = await harness()
    try {
      const tool = h.tools.get('start_subagent')
      expect(tool).toBeDefined()
      const result = await tool!.execute(
        { task: 'Fix the parser\nKeep the public API stable.', name: 'subagent-fix', worktree: '/wt/idle' },
        { agent: h.coordinator, signal: signal() },
      )
      expect(result.ok).toBe(true)
      const subagent = result.subagent as SubagentRow
      expect(subagent).toMatchObject({
        coordinatorSessionId: h.coordinator.id,
        name: 'subagent-fix',
        title: 'Fix the parser',
        status: 'running',
        worktreePath: '/wt/idle',
        taskId: null,
        taskStatus: 'in_progress',
        provider: 'spawn',
        attempt: 1,
      })
      expect(subagent.id).toMatch(/^subagent-/u)
      expect(subagent.childSessionId).toMatch(/^session-/u)
      expect(subagent.active).toBe(true)
      expect(subagent.state).toBe('running')

      expect(h.placed).toEqual([{
        path: '/wt/idle',
        owner: subagent.id,
        label: 'Fix the parser',
        sessionId: subagent.childSessionId,
      }])
      expect(h.activations).toHaveLength(1)
      const activation = h.activations[0]!
      expect(activation).toMatchObject({
        provider: 'spawn',
        parent: h.coordinator,
        childId: subagent.childSessionId,
        cwd: '/wt/idle',
        name: 'subagent-fix',
        delivery: 'parent',
      })
      expect(activation.prompt[0]?.text).toContain('Fix the parser')
      expect(activation.prompt[0]?.text).toContain('/wt/idle')
      expect(activation.prompt[0]?.text).toContain(subagent.id)
      expect(activation.prompt[0]?.text).toContain('tracks this dispatch')
      expect(activation.prompt[0]?.text).not.toContain('Claim it with team_task_update')
      expect(h.released).toEqual([])

      const saved = new SubagentRecordStore(join(h.stateDir, 'subagents.json')).get(subagent.id)
      expect(saved).toMatchObject({ id: subagent.id, status: 'running', taskStatus: 'in_progress', worktreePath: '/wt/idle' })
    } finally {
      await h.dispose()
    }
  })

  it('runs without a worktree and does not call the worktree manager', async () => {
    const h = await harness()
    try {
      const tool = h.tools.get('start_subagent')!
      const result = await tool.execute(
        { task: 'Review this diff', name: 'subagent-review' },
        { agent: h.coordinator, signal: signal() },
      )
      expect(result.ok).toBe(true)
      expect(result.subagent.worktreePath).toBeNull()
      expect(h.placed).toEqual([])
      expect(h.activations[0]?.cwd).toBeUndefined()
      expect(h.activations[0]?.prompt[0]?.text).toContain('inherited from the coordinator')
    } finally {
      await h.dispose()
    }
  })

  it('works without dsh-worktree-manager for project-directory Subagents and reports no worktree options', async () => {
    const h = await harness({ withoutWorktreeManager: true })
    try {
      const started = await h.service.startForAgent(h.coordinator, { task: 'Do a tracked task', name: 'subagent-a' }, signal())
      expect(started.status).toBe('running')
      const snapshot = await h.service.list()
      expect(snapshot.worktreeManagerAvailable).toBe(false)
      expect(snapshot.worktrees).toEqual([])
      expect(snapshot.subagents).toHaveLength(1)

      const failed = await h.tools.get('start_subagent')!.execute(
        { task: 'Needs a worktree', name: 'subagent-b', worktree: '/wt/idle' },
        { agent: h.coordinator, signal: signal() },
      )
      expect(failed.ok).toBe(false)
      expect(failed.error.code).toBe('subagent-manager/worktree-unavailable')
    } finally {
      await h.dispose()
    }
  })

  it('rejects a worktree placement error before starting a subagent and records the failure', async () => {
    const h = await harness({ placeError: new Error('worktree-manager/reserved') })
    try {
      const result = await h.tools.get('start_subagent')!.execute(
        { task: 'Fix things', name: 'subagent-reserved', worktree: '/wt/idle' },
        { agent: h.coordinator, signal: signal() },
      )
      expect(result.ok).toBe(false)
      expect(result.error.code).toBe('subagent-manager/start-failed')
      expect(result.error.message).toContain('worktree-manager/reserved')
      expect(h.activations).toEqual([])
      const snapshot = await h.service.list()
      expect(snapshot.subagents[0]?.status).toBe('failed')
      expect(snapshot.subagents[0]?.error).toContain('worktree-manager/reserved')
    } finally {
      await h.dispose()
    }
  })

  it('releases the worktree reservation when native subagent startup fails', async () => {
    const h = await harness({
      start: async () => { throw new Error('ACTIVATION_LIMIT_REACHED') },
    })
    try {
      const result = await h.tools.get('start_subagent')!.execute(
        { task: 'Fix things', name: 'subagent-fail', worktree: '/wt/idle' },
        { agent: h.coordinator, signal: signal() },
      )
      expect(result.ok).toBe(false)
      expect(result.error.code).toBe('subagent-manager/start-failed')
      const failed = (await h.service.list()).subagents[0]!
      expect(failed.status).toBe('failed')
      expect(failed.error).toContain('ACTIVATION_LIMIT_REACHED')
      expect(h.released).toEqual([{ path: '/wt/idle', id: 'res-1', owner: failed.id }])
    } finally {
      await h.dispose()
    }
  })
})

describe('SubagentManagerService records, tasks and native state', () => {
  it('creates an Agent Teams task only when Team mode is enabled and records its id', async () => {
    const enabled = await harness({ teamEnabled: true })
    try {
      const started = await enabled.service.startForAgent(enabled.coordinator, {
        task: 'Build the feature',
        title: 'Feature work',
        name: 'subagent-feature',
      }, signal())
      expect(started.taskId).toBe('task-1')
      expect(started.taskStatus).toBe('in_progress')
      expect(enabled.tasks).toEqual([{
        caller: enabled.coordinator,
        request: { subject: 'Feature work', description: 'Build the feature' },
      }])
      expect(enabled.activations[0]?.prompt[0]?.text).not.toContain('Claim it with team_task_update')
      expect(enabled.teamTasks.get('task-1')).toMatchObject({
        status: 'in_progress',
        ownerId: started.childSessionId,
      })
      expect(enabled.teamMutations).toContainEqual({
        taskId: 'task-1',
        action: 'reassign',
        owner: started.childSessionId,
      })
    } finally {
      await enabled.dispose()
    }

    const disabled = await harness({ teamEnabled: false })
    try {
      const started = await disabled.service.startForAgent(disabled.coordinator, {
        task: 'Build another feature',
        name: 'subagent-other',
      }, signal())
      expect(started.taskId).toBeNull()
      expect(started.taskStatus).toBe('in_progress')
      expect(disabled.tasks).toEqual([])
    } finally {
      await disabled.dispose()
    }
  })

  it('accepts explicit agent presets only from a provider that supports them', async () => {
    const h = await harness()
    try {
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Use a subagent preset',
        name: 'subagent-preset',
        agentPreset: 'subagent-preset',
      }, signal())
      expect(started.agentPreset).toBe('subagent-preset')
      expect(h.activations[0]?.agentPreset).toBe('subagent-preset')
    } finally {
      await h.dispose()
    }
  })

  it('updates the persisted state from native subagent start/end events', async () => {
    const h = await harness()
    try {
      const started = await h.service.startForAgent(h.coordinator, { task: 'Track native events', name: 'subagent-track' }, signal())
      ;(h.ctx as any).emit('subagent/end', { id: started.childSessionId, stopReason: 'completed' })
      expect((await h.service.get(started.id))?.state).toBe('done')
      expect((await h.service.get(started.id))?.settledAt).toEqual(expect.any(Number))

      ;(h.ctx as any).emit('subagent/start', { id: started.childSessionId })
      const runningAgain = await h.service.get(started.id)
      expect(runningAgain?.state).toBe('running')
      expect(Object.prototype.hasOwnProperty.call(runningAgain, 'settledAt')).toBe(false)

      ;(h.ctx as any).emit('subagent/end', { id: started.childSessionId, stopReason: 'error' })
      const failed = await h.service.get(started.id)
      expect(failed?.state).toBe('failed')
      expect(failed?.error).toContain('error')

      ;(h.ctx as any).emit('subagent/end', { id: started.childSessionId, stopReason: 'aborted' })
      expect((await h.service.get(started.id))?.state).toBe('canceled')
    } finally {
      await h.dispose()
    }
  })

  it('derives attention from native pending input and lists only idle worktrees', async () => {
    const h = await harness()
    try {
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Wait for approval',
        name: 'subagent-approval',
        worktree: '/wt/idle',
      }, signal())
      h.sessionStates[started.childSessionId] = { running: true, pendingInput: ['approval'] }
      const snapshot = await h.service.list({ coordinatorSessionId: h.coordinator.id })
      const row = snapshot.subagents.find(subagent => subagent.id === started.id)
      expect(row).toMatchObject({ state: 'attention', active: true, pendingInput: ['approval'] })
      expect(snapshot.subagents).toHaveLength(1)
      expect(snapshot.worktreeManagerAvailable).toBe(true)
      expect(snapshot.worktrees.map(option => option.path)).toEqual(['/wt/idle'])
    } finally {
      await h.dispose()
    }
  })

  it('scopes list_subagents to the calling Agent identity and rejects non-agent callers through the tool', async () => {
    const h = await harness()
    try {
      const started = await h.service.startForAgent(h.coordinator, { task: 'First task', name: 'subagent-first' }, signal())
      const other: SubagentAgent = { id: 'session-other' }
      const noCaller = await h.tools.get('list_subagents')!.execute({}, { signal: signal() })
      expect(noCaller.ok).toBe(false)
      expect(noCaller.error.code).toBe('subagent-manager/invalid-argument')
      const own = await h.tools.get('list_subagents')!.execute({}, { agent: h.coordinator, signal: signal() })
      expect(own.ok).toBe(true)
      expect(own.subagents.map((subagent: SubagentRow) => subagent.id)).toEqual([started.id])
      const others = await h.tools.get('list_subagents')!.execute({}, { agent: other, signal: signal() })
      expect(others.ok).toBe(true)
      expect(others.subagents).toEqual([])
    } finally {
      await h.dispose()
    }
  })

  it('marks an interrupted starting or running record canceled when its child is no longer live', async () => {
    const h = await harness()
    let subagentId: string
    let childId: string
    try {
      const started = await h.service.startForAgent(h.coordinator, { task: 'Survive reload', name: 'subagent-reload' }, signal())
      subagentId = started.id
      childId = started.childSessionId
      h.agents.delete(childId)
      await h.fiber.dispose()
      const reloadedFiber = await h.ctx.plugin(SubagentManagerService)
      const reloaded = h.ctx.get('subagentManager') as SubagentManagerService
      expect((await reloaded.get(subagentId))?.state).toBe('canceled')
      await reloadedFiber.dispose()
    } finally {
      await h.dispose()
    }
  })

  it('validates task and Subagent name, and lets the default provider be overridden programmatically', async () => {
    const h = await harness()
    try {
      await expect(h.service.startForAgent(h.coordinator, { task: '   ', name: 'subagent-a' }, signal()))
        .rejects.toMatchObject({ code: 'subagent-manager/invalid-argument' })
      await expect(h.service.startForAgent(h.coordinator, { task: 'Valid task', name: 'Bad_Name' }, signal()))
        .rejects.toMatchObject({ code: 'subagent-manager/invalid-name' })
      await expect(h.service.startForAgent(h.coordinator, { task: 'Valid task', name: 'lead' }, signal()))
        .rejects.toMatchObject({ code: 'subagent-manager/invalid-name' })
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Programmatic provider',
        name: 'subagent-provider',
        provider: 'fork',
      }, signal())
      expect(started.provider).toBe('fork')
    } finally {
      await h.dispose()
    }
  })
})

describe('SubagentManagerService HTTP API registration', () => {
  it('registers the authenticated route when webServer becomes available after initialization', async () => {
    const h = await harness()
    try {
      // Real DSH can initialize this optional service later than tools/subagents.
      // The registration must follow webServer availability instead of sampling once.
      const routes: Array<{ kind: string; path: string; auth: string; handler: Function }> = []
      const register = vi.fn((route: { kind: string; path: string; auth: string; handler: Function }) => {
        routes.push(route)
        return () => {}
      })
      h.ctx.provide('webServer', { register })
      await flushTasks()
      expect(register).toHaveBeenCalledTimes(1)
      expect(routes[0]).toMatchObject({
        kind: 'prefix',
        path: '/plugins/monozx-subagent-manager/api',
        auth: 'required',
      })

      const request = Object.assign(Readable.from([Buffer.from('{}')]), {
        method: 'POST',
        url: '/plugins/monozx-subagent-manager/api/list',
      })
      const response = {
        headersSent: false,
        status: 0,
        body: '',
        destroy: vi.fn(),
        writeHead(status: number) { this.status = status; this.headersSent = true },
        end(body: string) { this.body = body },
      }
      await routes[0]!.handler(request, response, { principal: { kind: 'owner' } })
      expect(response.status).toBe(200)
      expect(JSON.parse(response.body)).toMatchObject({ ok: true, value: { subagents: [] } })

      const denied = { ...response, headersSent: false, status: 0, body: '' }
      await routes[0]!.handler(
        Object.assign(Readable.from([]), { method: 'POST', url: '/plugins/monozx-subagent-manager/api/list' }),
        denied,
        { principal: { kind: 'guest' } },
      )
      expect(denied.status).toBe(403)
    } finally {
      await h.dispose()
    }
  })
})

describe('SubagentManagerService task settlement and controls', () => {
  it('auto-assigns, completes, reopens and removes Agent Teams tasks from native events', async () => {
    const h = await harness({ teamEnabled: true })
    try {
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Finish automatically',
        name: 'subagent-auto',
      }, signal())
      const taskId = started.taskId as string
      expect(taskId).toBe('task-1')
      expect(started.taskStatus).toBe('in_progress')
      expect(h.teamTasks.get(taskId)).toMatchObject({ status: 'in_progress', ownerId: started.childSessionId })

      ;(h.ctx as any).emit('subagent/end', {
        id: started.childSessionId,
        stopReason: 'completed',
        lastAssistantMessage: [{ type: 'text', text: 'Result ready.' }],
      })
      await flushTasks()
      expect(await h.service.get(started.id)).toMatchObject({
        status: 'done',
        state: 'done',
        taskStatus: 'completed',
        resultSummary: 'Result ready.',
      })
      expect(h.teamTasks.get(taskId)?.status).toBe('completed')

      ;(h.ctx as any).emit('subagent/start', { id: started.childSessionId })
      await flushTasks()
      const resumed = await h.service.get(started.id)
      expect(resumed).toMatchObject({ status: 'running', state: 'running', taskStatus: 'in_progress' })
      expect(resumed?.resultSummary).toBeUndefined()
      expect(h.teamTasks.get(taskId)?.status).toBe('in_progress')

      ;(h.ctx as any).emit('subagent/end', { id: started.childSessionId, stopReason: 'error' })
      await flushTasks()
      expect(await h.service.get(started.id)).toMatchObject({
        status: 'failed',
        state: 'failed',
        taskStatus: 'failed',
      })
      expect(h.teamTasks.get(taskId)?.status).toBe('deleted')
    } finally {
      await h.dispose()
    }
  })

  it('deletes a freshly created Agent Teams task when native startup fails', async () => {
    const h = await harness({
      teamEnabled: true,
      start: async () => { throw new Error('startup failed') },
    })
    try {
      const result = await h.tools.get('start_subagent')!.execute(
        { task: 'Cannot start', name: 'subagent-clean' },
        { agent: h.coordinator, signal: signal() },
      )
      expect(result.ok).toBe(false)
      expect(result.error.code).toBe('subagent-manager/start-failed')
      const failed = (await h.service.list()).subagents[0]!
      expect(failed).toMatchObject({ status: 'failed', taskStatus: 'failed', taskId: 'task-1' })
      expect(h.teamTasks.get('task-1')?.status).toBe('deleted')
    } finally {
      await h.dispose()
    }
  })

  it('hard-stops a running Subagent through its activation, scopes the tool to its coordinator and cleans the task', async () => {
    const h = await harness({ teamEnabled: true })
    try {
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Stop me',
        name: 'subagent-stop',
      }, signal())
      const dispose = h.disposals.get(started.childSessionId)
      expect(dispose).toBeDefined()

      const wrongCaller = await h.tools.get('stop_subagent')!.execute(
        { id: started.id },
        { agent: { id: 'session-other' }, signal: signal() },
      )
      expect(wrongCaller.ok).toBe(false)
      expect(wrongCaller.error.code).toBe('subagent-manager/not-found')

      const stopped = await h.tools.get('stop_subagent')!.execute(
        { id: started.id },
        { agent: h.coordinator, signal: signal() },
      )
      expect(stopped.ok).toBe(true)
      expect(stopped.subagent).toMatchObject({
        status: 'canceled',
        state: 'canceled',
        taskStatus: 'canceled',
        active: false,
        stopReason: 'canceled',
      })
      expect(dispose).toHaveBeenCalledTimes(1)
      expect(h.teamTasks.get('task-1')?.status).toBe('deleted')

      const again = await h.tools.get('stop_subagent')!.execute(
        { id: started.id },
        { agent: h.coordinator, signal: signal() },
      )
      expect(again.ok).toBe(false)
      expect(again.error.code).toBe('subagent-manager/not-active')
    } finally {
      await h.dispose()
    }
  })

  it('retries a settled Subagent with a linked new child and incrementing attempt', async () => {
    const h = await harness()
    try {
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Retry this work',
        title: 'Retry work',
        name: 'subagent-first',
      }, signal())
      ;(h.ctx as any).emit('subagent/end', { id: started.childSessionId, stopReason: 'error' })
      await flushTasks()

      const retried = await h.tools.get('retry_subagent')!.execute(
        { id: started.id },
        { agent: h.coordinator, signal: signal() },
      )
      expect(retried.ok).toBe(true)
      expect(retried.subagent).toMatchObject({
        retryOf: started.id,
        attempt: 2,
        task: 'Retry this work',
        title: 'Retry work',
        status: 'running',
        taskStatus: 'in_progress',
        worktreePath: null,
      })
      expect(retried.subagent.id).not.toBe(started.id)
      expect(retried.subagent.childSessionId).not.toBe(started.childSessionId)
      expect(h.activations).toHaveLength(2)
      expect(await h.service.get(started.id)).toMatchObject({ status: 'failed' })

      await expect(h.service.retry(retried.subagent.id, {}, signal()))
        .rejects.toMatchObject({ code: 'subagent-manager/not-settled' })
      const wrongCaller = await h.tools.get('retry_subagent')!.execute(
        { id: started.id },
        { agent: { id: 'session-other' }, signal: signal() },
      )
      expect(wrongCaller.ok).toBe(false)
      expect(wrongCaller.error.code).toBe('subagent-manager/not-found')
    } finally {
      await h.dispose()
    }
  })

  it('archives settled records out of list views without removing the record or stopping active work', async () => {
    const h = await harness()
    try {
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Archive this later',
        name: 'subagent-archive',
      }, signal())
      await expect(h.service.archive(started.id))
        .rejects.toMatchObject({ code: 'subagent-manager/not-settled' })

      ;(h.ctx as any).emit('subagent/end', { id: started.childSessionId, stopReason: 'completed' })
      await flushTasks()
      const archived = await h.tools.get('archive_subagent')!.execute(
        { id: started.id },
        { agent: h.coordinator, signal: signal() },
      )
      expect(archived.ok).toBe(true)
      expect(archived.subagent.archivedAt).toEqual(expect.any(Number))

      const listed = await h.tools.get('list_subagents')!.execute({}, { agent: h.coordinator, signal: signal() })
      expect(listed.ok).toBe(true)
      expect(listed.subagents).toEqual([])
      expect((await h.service.list()).subagents).toEqual([])
      expect((await h.service.list({ includeArchived: true })).subagents.map(row => row.id)).toEqual([started.id])
      expect(await h.service.get(started.id)).toMatchObject({ archivedAt: expect.any(Number), status: 'done' })

      const wrongCaller = await h.tools.get('archive_subagent')!.execute(
        { id: started.id },
        { agent: { id: 'session-other' }, signal: signal() },
      )
      expect(wrongCaller.ok).toBe(false)
      expect(wrongCaller.error.code).toBe('subagent-manager/not-found')
    } finally {
      await h.dispose()
    }
  })

  it('falls back to native interrupt when no activation dispose handle is available', async () => {
    const h = await harness({
      start: async (spec) => ({ childId: spec.childId, name: spec.name ?? 'subagent', messageId: 'msg-1' }),
    })
    try {
      const started = await h.service.startForAgent(h.coordinator, {
        task: 'Interrupt fallback',
        name: 'subagent-fallback',
      }, signal())
      const stopped = await h.service.stop(started.id, signal())
      expect(stopped.status).toBe('canceled')
      expect(h.interrupt).toHaveBeenCalledWith(started.childSessionId, { kind: 'user' })
    } finally {
      await h.dispose()
    }
  })
})

describe('SubagentManagerService helpers', () => {
  it('builds a self-contained Subagent brief', () => {
    const prompt = buildSubagentPrompt({
      name: 'subagent-fix',
      coordinatorSessionId: 'session-parent',
      task: 'Change the parser',
      title: 'Parser fix',
      worktreePath: '/wt/fix',
    })
    expect(prompt).toContain('Subagent subagent-fix')
    expect(prompt).toContain('/wt/fix')
    expect(prompt).toContain('Change the parser')
    expect(prompt).toContain('tracks this dispatch')
    expect(prompt).not.toContain('Claim it with team_task_update')
  })

  it('defaults the state directory under the DSH home or an explicit override', () => {
    const previousOverride = process.env.DSH_SUBAGENT_MANAGER_STATE_DIR
    const previousHome = process.env.DSH_HOME
    try {
      process.env.DSH_SUBAGENT_MANAGER_STATE_DIR = '/tmp/explicit-subagent-state'
      expect(defaultSubagentManagerStateDirectory()).toBe('/tmp/explicit-subagent-state')
      delete process.env.DSH_SUBAGENT_MANAGER_STATE_DIR
      process.env.DSH_HOME = '/tmp/dsh-home'
      expect(defaultSubagentManagerStateDirectory()).toBe('/tmp/dsh-home/subagent-manager')
    } finally {
      if (previousOverride === undefined) delete process.env.DSH_SUBAGENT_MANAGER_STATE_DIR
      else process.env.DSH_SUBAGENT_MANAGER_STATE_DIR = previousOverride
      if (previousHome === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = previousHome
    }
  })
})
