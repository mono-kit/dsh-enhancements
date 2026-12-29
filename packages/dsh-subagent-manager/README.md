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
  - `stop_subagent` hard-stops a running record (disposes its activation);
    `retry_subagent` starts a new linked child; `archive_subagent` hides a
    settled record from list views.
- **Optional worktree placement**: when
  [`@monozx/dsh-worktree-manager`](../dsh-worktree-manager/README.md) is
  installed and the call names a worktree, the plugin reserves it with
  `place()` before starting the child and releases the reservation when startup
  fails. Without a worktree, the subagent inherits the coordinator directory.
- **Automatic task lifecycle**: every `SubagentRecord` carries a plugin-owned
  `taskStatus` (`pending` → `in_progress` → `completed` / `failed` /
  `canceled`) driven by native `subagent/start` and `subagent/end` events. When
  Agent Teams is enabled and a shared task was created, the plugin assigns it
  to the child on start, completes it on success, deletes it on failure/cancel
  and deletes it when startup fails. The child is no longer asked to manage the
  task board. Native `lastAssistantMessage`, stop reason and error are stored
  as `resultSummary` / `stopReason` / `error` on settlement.
- **Hard stop, retry and archive**: `stop_subagent` disposes the live
  activation and marks the record canceled; `retry_subagent` creates a new
  child with `retryOf` and an incremented `attempt`, reusing the original
  worktree when it is still idle; `archive_subagent` hides a settled record
  from list views without touching the Session, logs or worktree. The native
  Subagents hover details expose Stop, Retry and Archive actions.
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
- **Authenticated same-origin API** for the Client (`POST /plugins/monozx-subagent-manager/api/`
  `list`, `start`, `stop`, `retry`, `archive`), owner-only. The Client polls
  every 4 seconds and refreshes on focus and after an action.
- **Compatibility + upstream ledger**: Host and Client mount through
  `@monozx/dsh-compat` from `src/compat.manifest.ts`; package-owned gaps are
  tracked in [`upstream-ledger/`](upstream-ledger/).

## Screenshots

These screenshots come from this package's real-DSH compatibility scenario on
DSH Web `0.4.0-alpha.1`, using the light theme and an isolated profile. The
deterministic mock model only triggers the `start_subagent` tool call; tool
execution, the native subagent runtime, the Host API and the Client are real.
The isolated profile does not install the optional worktree manager, so the
disabled worktree control and Start button in the first screenshot are
expected.

### New Subagent dialog

Opened from `+ Subagent` in the composer or the hover `+` on a Session row. The
dialog uses DSH's native surface tokens such as `--dsw-alias-bg-layer-2`,
compact native-scale controls, and the Session title instead of a raw session
id. Without an available worktree, Start stays disabled. Creating the shared
task is optional, and an enabled shared task follows the Subagent state
automatically.

![New Subagent dialog using DSH native surface tokens; Start is disabled without worktree-manager](docs/screenshots/01-dialog.png)

### Running Subagent in native hover details

The plugin does not add a second subagent list. Hovering a row in the native
**Subagents** activity shows the plugin-owned record: Running state, task In
progress, worktree isolation, task title and dispatch id. A running record
offers **Stop**; the Session row shows the active-record count badge.

![Running Subagent with native hover details and Stop action](docs/screenshots/02-running-hover.png)

### Hard stop

**Stop** disposes the current activation through `stop_subagent`. The same
hover card updates to Canceled / Canceled, keeps any captured result summary,
and offers **Retry** and **Archive** for the settled record.

![Canceled Subagent showing Retry and Archive actions](docs/screenshots/03-stopped-hover.png)

### Retry

**Retry** creates a new native child with a new dispatch id, `attempt: 2` and
`retryOf` pointing to the stopped record. The native Subagents list keeps both
children; the active retried row shows its new details and Stop action.

![Active retried child with a new dispatch id; both native rows remain listed](docs/screenshots/04-retry-running.png)

### Archive

**Archive** only hides the settled plugin record from plugin list views. Its
native child Session remains in the Subagents list and keeps its native hover
card, without the plugin details block. Session logs and commits are not
deleted.

![Archived old child still listed natively; its hover card contains only native details](docs/screenshots/05-archived-old.png)

### Automatic completion settlement

When the retried child completes, the native `subagent/end` event moves the
record to Done / Completed and stores the result summary shown in the hover
card. A settled completed record offers Archive instead of Stop or Retry.

![Completed retried child showing Done, Completed and the result summary](docs/screenshots/06-completed-hover.png)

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

Lists only non-archived SubagentRecords whose `coordinatorSessionId` equals the
calling Agent's Session id. Returns `{ ok: true, subagents }`.

### `stop_subagent`, `retry_subagent`, `archive_subagent`

Each takes a dispatch `id` owned by the calling Session. `retry_subagent` also
accepts an optional replacement `worktree` (an empty string retries without
worktree placement) and `name`. Stop applies only to a starting/running record;
retry requires a settled record; archive requires a settled record and removes
it from list views while keeping the record readable through `get`.
Native `interrupt_agent` remains the soft turn-interrupt control.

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
await ctx.subagentManager.list({ coordinatorSessionId?, includeArchived? }, signal?)
await ctx.subagentManager.get(subagentId, signal?)
await ctx.subagentManager.stop(subagentId, signal?)
await ctx.subagentManager.retry(subagentId, { worktree?, name? }, signal?)
await ctx.subagentManager.archive(subagentId)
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
- Task synchronization with Agent Teams is best-effort: it needs a live
  coordinator Agent and an Agent Teams task that can be mutated. If Team mode
  is off, the plugin-owned `taskStatus` still tracks the dispatch. Agent Teams
  has no failed/canceled task state, so failed or canceled tasks are deleted;
  if a dependent task blocks deletion, the Team task remains while the
  SubagentRecord still records the failure.
- Hard stop disposes the captured activation. Worktree holder release then
  follows the native agent disposal / worktree-manager hook; this combined path
  has not yet been verified in a real DSH Web session. Retry reuses the original
  worktree only while it is idle; if the old child still holds it, pass another
  idle worktree.
- There is no new mailbox, permanent dispatch fencing, SSE channel, dedicated
  list, global board or Bots layer. Retry/stop/archive are available through
  tools and native hover-detail actions, not a full management dashboard.
  Native completion/messaging and the native Subagents panel provide the live loop.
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

Package tests cover Host start/list/state/event behavior, late HTTP route
registration, task settlement and controls, the Client store, native-row
details and components with mocks.

A real DSH Web scenario lives in `tests/dsh/subagent-manager.spec.mjs` and covers
both declared features, `subagent-host` and `subagent-ui`:

```sh
pnpm run test:dsh-compat -- \
  --package @monozx/dsh-subagent-manager \
  --profile full --scenario subagent-manager-ui --slow-ms 20000 \
  --out .cache/dsh-compat/sm-ui-full
```

It installs the packed bundle into an isolated profile for each DSH target.
The deterministic mock model only chooses `start_subagent` on the coordinator's
first turn; DSH executes the real Host tool and native subagent runtime. The
scenario asserts the real Client dialog's native surface token and hidden raw
session id, both dialog entry points, the native Subagents row and sidebar
badge, hover details, Stop, Retry, Archive, completion auto-settlement and the
persisted result summary. It writes six screenshots and a `report.html` under
the output directory.

Current recorded run: **6/6 passed** across every published DSH version in the
declared range — `0.4.0-alpha.1`, `0.4.0-alpha.2`, `0.4.0-alpha.3`,
`0.4.0-rc.1`, `0.4.0-rc.2` and `0.4.1-alpha.1` — with six screenshots per
target and no page or console errors. The `0.4.1-alpha.1` target uses Agent
Mode, where the coordinator reaches the same real Host tool through
`run_code` → `tools.start_subagent(...)`.

The matrix installs only declared dependencies, so this isolated profile has no
`worktree-manager`: the dialog's worktree control and Start button are asserted
disabled. Real worktree placement/reservation-to-lease, live Agent Teams task
sync, and release of a worktree holder after hard stop are still not covered by
this real-DSH scenario.
