# Worktree manager

**English** · [中文](README.zh.md)

A cross-Session management layer over DSH's built-in Git worktree runtime. It does
not create, enter or leave worktrees; use DSH's own New Session worktree flow or
the `enter_worktree` tool for that. This bundle adds inventory, risk, occupancy,
lightweight metadata, guarded removal and dispatch-facing reservations with
logical parent ownership.

## Features

- **Worktrees panel** in the left sidebar: linked worktrees grouped by repository,
  defaulting to all configured workspaces with an optional workspace filter;
  status filter, change summary, commit time, base-branch comparison and
  associated Sessions are shown too.
- **Safe removal**: a live Session lease is a hard blocker; uncommitted changes
  require explicit confirmation; a missing checkout offers cleanup of only its
  Git registration. Branches and commits are always retained.
- **Status and notes**: four fixed statuses (`To do`, `In progress`, `In review`,
  `Done`), one local single-line note and an optional logical parent worktree
  per worktree. The parent is ownership metadata, independent of the Git base.
- **Placement for orchestration**: reserve an idle, unreserved worktree for a
  Session that will enter later, optionally recording its logical parent in the
  same call. The reservation is exclusive, expires after a chosen TTL and blocks
  removal and entries by other Sessions. The reserved Session's entry turns it
  into the normal occupancy lease.
- **Session environment row**: when the current Session works inside a managed
  worktree, the Environment section shows its status and note; clicking it opens
  the panel with that row expanded.
- **Agent tools**: `list_worktrees`, `get_worktree`, `set_worktree_meta` and
  `remove_worktree`. `list_worktrees` covers every configured workspace by
  default; passing `workspaceId` filters it to one workspace. Agent-initiated
  removal additionally asks through DSH's normal approval channel.
- **Compatibility gate**: the Host service and Client UI mount through
  `@monozx/dsh-compat` from `src/compat.manifest.ts`. Required services are
  declared once; `uiWorkspace` is optional, so the panel still loads without
  open-session/start-session shortcuts. The package's upstream gaps are tracked
  in [`upstream-ledger/`](upstream-ledger/).

## Install

In DSH Web open **Plugins → Add plugin** and use
`@monozx/dsh-worktree-manager`, or run:

```sh
dsh plugin --profile web add @monozx/dsh-worktree-manager
```

The bundle declares DSH `^0.4.0-rc.1` in [`support.json`](support.json); the root
build mirrors that range into `engines.dsh`.

## Safety model

Every Session working inside a linked worktree holds an exclusive native
`flock` holder lock for as long as its working directory remains there. Entry
and removal serialize through a short-lived per-worktree gate lock:

- Entry acquires its holder while holding the gate, then validates that the
  checkout still exists and its Git registration is complete.
- New and resumed Sessions wait for their worktree lease before their queued
  work starts; if the lease cannot be acquired, the Session is not announced.
- Removal holds the gate for the whole operation, probes every holder, and
  refuses while any holder lock is still live.
- Clean checkouts are removed without `--force`; force is used only after an
  explicit uncommitted-changes confirmation. Worktrees locked in Git are refused
  and must be unlocked first.
- A crashed process loses its kernel lock automatically; a later removal or
  inventory read reclaims the stale holder file under the gate.
- A reservation is a durable JSON claim in the same per-worktree state
  directory. Acquiring one holds the gate, so it cannot race with removal or
  another reservation. It refuses when a live holder exists, and removal refuses
  while a reservation is active. The reserved Session's entry keeps it until
  its working-directory commit succeeds, then consumes it under the gate; a
  failed commit leaves the reservation in force. Other Sessions are refused
  with `worktree-manager/reserved`. A
  reservation is released explicitly or lapses at its TTL (five minutes by
  default, 24 hours at most), after which stale records are collected lazily.
- Releasing or failing a directory move releases only the affected lease; a
  failed commit keeps the previous lease and any pending reservation.
- A Git submodule or nested ordinary repository is not treated as a linked
  worktree; when it is nested inside a linked worktree, the enclosing
  worktree's lease still protects it.

Leases use the native POSIX `flock` binding available on macOS and Linux. On
other platforms the inventory and metadata still work, but occupancy/removal
and reservations report an unsupported-platform error instead of using an
unsafe fallback.

## Orchestration API

Other plugins call the in-process service as `ctx.worktreeManager`:

```ts
// Choose an idle existing worktree from list()/get_worktree(), then place it
// for the Session the dispatcher is about to start.
const placement = await ctx.worktreeManager.place({
  path: worktreePath,
  owner: dispatchId,          // idempotent retry key for this dispatch attempt
  label: 'Worker: fix parser',
  sessionId: workerSessionId, // the only Session allowed to enter
  ttlMs: 300_000,             // optional; default 5 minutes, max 24 hours
  parentPath: coordinatorPath, // optional logical parent, or null to clear
})

// Release an abandoned dispatch; a repeated release returns { released: false }.
await ctx.worktreeManager.releaseReservation({
  path: worktreePath,
  id: placement.reservation.id,
  owner: dispatchId,
})
```

`reserve()` is the same claim without the optional parent change. Inventory rows
expose the active `reservation` and `meta.parentPath`, and the panel shows both;
a reserved worktree cannot be deleted from the panel either. The reserved
Session then enters through the normal DSH runtime (for example the worktree
new-session flow or `enter_worktree`), which consumes the reservation and holds
the regular lease. Creating a new worktree and choosing its Git base remain DSH
runtime responsibilities (`worktrees.request` before the first turn); after
creation, record a logical parent with `updateMeta({ path, parentPath })` or let
`place()` do it for an existing worktree.

Errors are structured: `worktree-manager/reserved` carries the active
reservation, `worktree-manager/occupied` carries live holders,
`worktree-manager/reservation-mismatch` rejects a wrong id/owner, and
`worktree-manager/invalid-parent` rejects a missing, self or cyclic parent. See
[`docs/orchestration-api.md`](docs/orchestration-api.md) for lifecycle details
and the dispatch sequence.

## Real DSH evidence

The compatibility scenario runs against DSH 0.4.0-rc.1 with real temporary Git
worktrees. The panel lists clean, dirty and missing worktrees; the dialog
requires an explicit checkbox before deleting uncommitted changes.

![Worktrees panel in DSH 0.4.0-rc.1](docs/screenshots/dsh-0.4-panel.png)

![Dirty worktree deletion requires confirmation](docs/screenshots/dsh-0.4-dirty-confirm.png)

## Verification

- Unit tests use real temporary Git repositories and real native locks:
  inventory, risk, metadata, Sessions, multiple holders, gate contention, crash
  reclaim, blocked removal, dirty confirmation, missing-registration cleanup
  and branch retention. Orchestration tests cover exclusive reservation,
  idempotent renewal and release, blocked entries and removal, expiry, shared
  state across coordinator instances and logical parent validation.
- A real DSH 0.4.0-rc.1 compatibility scenario installs this bundle in an
  isolated Web profile, opens the panel against a real Git repository, saves a
  note, deletes a dirty worktree after checking the confirmation box, cleans a
  missing registration, and captures screenshots. See
  [`tests/dsh/worktree-manager.spec.mjs`](tests/dsh/worktree-manager.spec.mjs).
- The working-directory lease hook and the Client environment row have unit and
  component coverage. A real-Web scenario that starts a Session in a worktree
  is not included yet.

Run the package checks with:

```sh
pnpm --filter @monozx/dsh-worktree-manager test
pnpm --filter @monozx/dsh-worktree-manager typecheck
pnpm --filter @monozx/dsh-worktree-manager build
pnpm run test:dsh-compat -- --package @monozx/dsh-worktree-manager --dsh 0.4.0-rc.1
```

## First-version limits

- Leases and removal are POSIX-only (macOS/Linux).
- Reservations are POSIX-only as well and cover existing linked worktrees on
  this machine; remote hosts, automatic candidate selection, automatic branch
  deletion and setup hooks are not included.
- The Host caches inventory snapshots and invalidates them through Git/filesystem
  watchers; an authenticated same-origin SSE stream pushes updates to open
  panels and Session environment rows. Manual Refresh forces a fresh scan.
- Branch deletion, PR/issue linking, custom statuses and a drag-and-drop board
  are out of scope.

## License

MIT © mono-kit contributors. See [LICENSE](LICENSE).
