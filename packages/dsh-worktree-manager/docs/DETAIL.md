# Worktree manager

The Worktree manager adds a cross-Session layer over DSH's built-in Git worktree runtime. It never creates, enters or exits worktrees itself; use DSH's normal New Session worktree flow or the `enter_worktree` tool for that.

## What it shows

- **Worktrees**: linked Git worktrees across every configured workspace by default, grouped by repository. An optional workspace filter narrows the inventory to one workspace.
- **Risk**: uncommitted file counts and tracked line changes, commit time, and comparison against the repository's main checkout branch.
- **Occupancy**: Sessions that currently hold a live worktree lease, plus Sessions whose effective working directory is inside the worktree.
- **Metadata**: a fixed status (`To do`, `In progress`, `In review`, `Done`), a single-line local note and an optional logical parent worktree (ownership metadata, independent of the Git base).
- **Reservations and placement**: `ctx.worktreeManager.place()` / `reserve()` assign an idle existing worktree to a Session that will enter later; `releaseReservation()` frees an abandoned claim. Rows show the active reservation, and the panel refuses deletion until it is released or expires. See [orchestration-api.md](orchestration-api.md).

## Safe removal

Removal keeps the branch and its commits. A live lease holder is a hard blocker: leave the worktree in that Session or close it first. An active reservation is also a hard blocker until it is released or expires. A worktree with uncommitted changes requires an explicit checkbox confirmation in the panel, or `confirmDirty=true` plus DSH approval when an agent asks for it. A missing checkout directory is handled as “Clean up record” and removes only the Git registration. Locked worktrees are refused with `worktree-manager/locked`; unlock them with Git first. A clean checkout is removed without `--force`, so Git refuses it if changes appear after the manager's check.

Leases use the native POSIX `flock` available on macOS and Linux. On other platforms the inventory and metadata still work, but live occupancy and removal report an unsupported-platform error rather than falling back to an unsafe check.

## Agent tools

`list_worktrees`, `get_worktree`, `set_worktree_meta`, and `remove_worktree`. `list_worktrees` aggregates every configured workspace by default and accepts an optional `workspaceId` filter. `set_worktree_meta` also accepts `parentPath` or `clearParent`. Removal asks through DSH's normal approval flow. Reservations are a plugin-facing service API rather than an agent tool in this version.

## Limits of the first version

- No branch deletion, PR/issue linking, custom statuses, or drag-and-drop board.
- Reservations are POSIX-only, cover one existing linked worktree on this machine and last at most 24 hours. There is no automatic candidate selection or setup hook.
- The Host keeps a short-lived inventory snapshot and watches existing repositories' Git administration data and linked worktree roots for changes. After a debounced background rescan it pushes an `inventory` event over an authenticated same-origin SSE stream; open panels and Session environment rows refresh from the updated cache. Manual Refresh and pre-removal checks force a fresh scan, and a four-minute TTL covers missed events or newly added repositories/workspaces.
- Leases cover working directories entered through DSH after the plugin is active. A Session already in a worktree before installation is attached when the plugin initializes or when the next working-directory access is validated.
- New or resumed Sessions wait for their lease before queued work starts; if the lease cannot be acquired, Session creation/resume fails instead of running unprotected.
