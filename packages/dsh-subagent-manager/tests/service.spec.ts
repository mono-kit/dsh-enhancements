import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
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
    return { childId: spec.childId, name: spec.name ?? 'subagent', messageId: 'msg-1' }
  })
  ctx.provide('subagents', {
    startActivation: vi.fn(async (spec: SubagentActivationInput) => {
      activations.push(spec)
      return await start(spec)
    }),
    // A method that reads `this`, like the real SubagentRuntime; detached
    // calls fail with "reading 'providers'".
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
        return { id: 'task-1', revision: 1 }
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
        provider: 'spawn',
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
      expect(h.released).toEqual([])

      const saved = new SubagentRecordStore(join(h.stateDir, 'subagents.json')).get(subagent.id)
      expect(saved).toMatchObject({ id: subagent.id, status: 'running', worktreePath: '/wt/idle' })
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
      expect(enabled.tasks).toEqual([{
        caller: enabled.coordinator,
        request: { subject: 'Feature work', description: 'Build the feature' },
      }])
      expect(enabled.activations[0]?.prompt[0]?.text).toContain('task-1')
      expect(enabled.activations[0]?.prompt[0]?.text).toContain('Claim it with team_task_update')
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

describe('SubagentManagerService helpers', () => {
  it('builds a self-contained Subagent brief', () => {
    const prompt = buildSubagentPrompt({
      name: 'subagent-fix',
      coordinatorSessionId: 'session-parent',
      task: 'Change the parser',
      title: 'Parser fix',
      worktreePath: '/wt/fix',
      taskId: 'task-7',
    })
    expect(prompt).toContain('Subagent subagent-fix')
    expect(prompt).toContain('/wt/fix')
    expect(prompt).toContain('task-7')
    expect(prompt).toContain('Change the parser')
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
