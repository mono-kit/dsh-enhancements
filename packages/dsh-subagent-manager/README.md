# Subagent Manager

Extensions for DSH's native subagent runtime. The bundle introduces **no new
agent type**: every executor is a native continuable subagent. For subagents
started through this bundle's launcher, it keeps one plugin-owned
`SubagentRecord` with dispatch identity, worktree and shared-task metadata.

## Features

- **Agent tools**
  - `start_subagent` starts a native continuable subagent with a pre-reserved
    child session id, an optional existing idle worktree as its starting
    `cwd`, an optional independent Agent preset, and a self-contained initial
    brief.
  - `list_subagents` lists the SubagentRecords created by the calling Session,
    with live state derived from the native Session.
- **Optional worktree placement**: when
  [`@monozx/dsh-worktree-manager`](../dsh-worktree-manager/README.md) is
  installed and the call names a worktree, the plugin reserves it with
  `place()` before starting the child and releases the reservation when startup
  fails. Without a worktree, the subagent inherits the coordinator directory.
- **Optional Agent Teams task**: when Agent Teams is enabled on the
  coordinator's root Session, `start_subagent` creates a shared task and
  includes its id and claim/complete instruction in the brief. If Team mode is
  off, no task is created.
- **One native list, enriched rows**: DSH's native **Subagents** activity
  already lists every child Session. The plugin does **not** register a second
  list. It adds SubagentRecord facts — state, worktree, shared task and
  dispatch id — to the native Subagents hover card through
  `conversation.session.panel.activity.item.details` keyed `subagents`.
  Subagents without a record keep their unmodified native details.
- **Additive entry points**: an active-record count badge in the Session row
  trailing seat, a hover `＋` action that opens the New Subagent dialog for
  that Session, a `＋ Subagent` control in the composer's left toolbar, and a
  plugin-owned New Subagent overlay. The sidebar and Workspace browser are not
  replaced.
- **Authenticated same-origin API** for the Client (`POST /plugins/monozx-subagent-manager/api/list`
  and `/start`), owner-only. The Client polls every 4 seconds and refreshes on
  focus and after a start.
- **Compatibility + upstream ledger**: Host and Client mount through
  `@monozx/dsh-compat` from `src/compat.manifest.ts`; package-owned gaps are
  tracked in [`upstream-ledger/`](upstream-ledger/).

## Install

In DSH Web open **Plugins → Add plugin** and enter
`@monozx/dsh-subagent-manager`, or run:

```sh
dsh plugin --profile web add @monozx/dsh-subagent-manager
```

It requires DSH `^0.4.0-alpha.1` (rc.1 and later 0.4 releases are included).
Install [`@monozx/dsh-worktree-manager`](../dsh-worktree-manager/README.md) as
well to place subagents in isolated worktrees:

```sh
dsh plugin --profile web add @monozx/dsh-worktree-manager
```

Agent Teams task creation additionally needs the DSH Agent Teams packages and
**Agent teamwork** enabled on the coordinator Session.

## Records, not a new agent type

Every executor is a normal native subagent. A subagent started through
`start_subagent` (or the New Subagent dialog) additionally gets a durable
`SubagentRecord` owned by this plugin. The record is extension metadata, not a
second kind of agent: ordinary `subagent` / `subagent_fork` calls keep working
and simply have no record and no extra hover details.

Native `subagent/start` and `subagent/end` events update the record. Native
`pendingInput` from the Session controller is derived at read time as the
`attention` state. Native completion notices, `send_message`, `wait_agent` and
Agent Teams tasks remain the runtime mechanisms; this bundle adds no mailbox.

## Tool arguments

### `start_subagent`

| Argument | Required | Meaning |
|---|---|---|
| `task` | yes | Complete brief delivered as the subagent's first message |
| `title` | no | Short label for the subagent and shared task; defaults to the task's first line |
| `name` | no | Native subagent name (`[a-z][a-z0-9-]{0,31}`, not `lead`); defaults to `subagent-<id>` |
| `worktree` | no | Existing idle worktree directory; reserved through the worktree manager and passed as child `cwd` |
| `agentPreset` | no | Independent preset; requires an in-process provider that supports presets |
| `trackTask` | no | Create an Agent Teams shared task when Team mode is enabled; default `true` |

The tool returns `{ ok: true, subagent }` or
`{ ok: false, error: { code, message, details? } }`.

### `list_subagents`

Lists only SubagentRecords whose `coordinatorSessionId` equals the calling
Agent's Session id. Returns `{ ok: true, subagents }`.

## UI placement

The floating/docked **Session panel** in the Chat View (whose first section is
Environment) hosts the native **Subagents** activity. That is the only
child-session list; this bundle does not add a duplicate list. It
enriches the hover details of rows whose child Session has a SubagentRecord
and adds these entry points:

| Surface | DSH slot / service |
|---|---|
| Active-record badge | `sidebar.session.row.trailing` |
| Hover start button | `sidebar.workspaces.session.row.action` |
| Composer `+ Subagent` | `conversation.input.left` |
| Native Subagent row details | `conversation.session.panel.activity.item.details`, key `subagents` |
| New Subagent overlay | `shell.overlay` |

The dialog lists only idle, unreserved worktrees returned by the worktree
manager (across its supported workspaces). If the manager is absent or has no
idle worktree, starting from the dialog is disabled; the session can still call
`start_subagent` without a worktree.

## Host API

The Host service is `ctx.subagentManager` (exported as `SubagentManagerService`):

```ts
await ctx.subagentManager.startForAgent(parentAgent, { task, title?, name?, worktree?, agentPreset?, trackTask? }, signal?)
await ctx.subagentManager.start({ coordinatorSessionId, task, worktree? }, signal?)
await ctx.subagentManager.list({ coordinatorSessionId? }, signal?)
await ctx.subagentManager.get(subagentId, signal?)
```

SubagentRecords are stored under `~/.dsh/subagent-manager/subagents.json` (or
`DSH_SUBAGENT_MANAGER_STATE_DIR`). Conversations stay in the native Session log.
The store writes atomically and marks non-terminal records as canceled on load
when their child is no longer live.

## Known limits (first version)

- Worktree placement needs an **existing idle worktree**; creating a new
  worktree, setup hooks and branch selection remain DSH runtime work.
- The reserved-worktree → live-lease transition for a child that starts
  directly with `cwd` relies on the worktree manager's working-directory hook;
  it is not yet verified in a real DSH Web session.
- The New Subagent dialog lists idle worktrees from every workspace the
  worktree manager reports; it does not filter to the coordinator's current
  project.
- A shared task is created before native startup. If startup then fails, the
  task can remain pending; the record is marked failed and the worktree
  reservation is released.
- There is no new mailbox, hard dispatch fencing, retry button, SSE channel,
  dedicated list, global board or Bots layer. Native subagent
  completion/messaging and the native Subagents panel provide the live loop.
- Client polling may show pending-input attention up to roughly four seconds
  late; window focus and starting a subagent refresh immediately.

## Development and verification

```sh
pnpm --filter @monozx/dsh-subagent-manager test
pnpm --filter @monozx/dsh-subagent-manager run typecheck
pnpm --filter @monozx/dsh-subagent-manager run build
pnpm run check:upstream
pnpm run check:api
pnpm run check:compat
```

Package tests cover Host start/list/state/event behavior and the Client store,
native-row details, components and compat entry with mocks. The Host tools were
also smoke-tested on the running DSH Local Build 0.4.0-alpha.1:
`start_subagent` returned a live record, `subagent-smoke` completed with
`SUBAGENT_OK`, and `list_subagents` returned its `done` record. The real browser
UI and the worktree reservation-to-lease transition remain the next verification
steps (see the ledger `probe` entries).
