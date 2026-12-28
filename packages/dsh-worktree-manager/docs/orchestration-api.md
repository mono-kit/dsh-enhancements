# Orchestration API: placing existing worktrees

The worktree manager is the placement resource for future Worker dispatch plugins. It owns the question "may this Session enter this worktree, and may anyone delete it?" DSH's worktree runtime still owns creating a worktree, choosing its Git base branch and moving a Session's working directory. A logical parent is ownership metadata and never chooses the Git base.

## Reserve or place an existing worktree

`ctx.worktreeManager.place(request)` assigns an existing idle worktree to a Session that has not entered it yet. It is one call that:

1. validates the optional logical parent;
2. reserves the worktree exclusively for `sessionId`;
3. records `parentPath` when supplied (or clears it with `null`).

`reserve(request)` is the same claim without the parent change. Both reject when a live holder exists (`worktree-manager/occupied`) or when another reservation is active (`worktree-manager/reserved`).

```ts
const placement = await ctx.worktreeManager.place({
  path: worktreePath,          // existing managed linked worktree
  owner: dispatchId,           // idempotency key for this dispatch attempt
  label: 'Worker: fix parser', // optional single-line display label
  sessionId: workerSessionId,  // the only Session allowed to enter
  ttlMs: 300_000,              // optional; default 300000, max 86400000
  parentPath: coordinatorPath, // optional; null clears, omitted keeps
})
placement.reservation // { id, path, owner, label?, sessionId, createdAt, expiresAt }
placement.meta        // WorktreeMeta including parentPath after the change
```

`owner` identifies a dispatch attempt or another reservation holder, not a plugin name. Retrying `reserve()` or `place()` with the same `owner`, `sessionId` and path extends the active reservation: the `id` and `createdAt` stay, `expiresAt` moves to now plus the new TTL (or the default when `ttlMs` is omitted), and a supplied label replaces the stored one. Any other owner or any other Session gets `worktree-manager/reserved`; a worktree with live holders gets `worktree-manager/occupied`.

## What a reservation protects

While active, a reservation:

- blocks removal with `worktree-manager/reserved` (the delete dialog shows a read-only explanation and no confirm button);
- rejects an entry attempt by any other Session with `worktree-manager/reserved`, before its working directory changes;
- is listed on the inventory row as `reservation`, so a dispatcher can avoid choosing it again.

The reserved Session's entry consumes the reservation under the per-worktree gate and proceeds to acquire its normal occupancy holder lease. From that point protection is the regular holder lease: another Session may still join a worktree that already has holders unless a reservation says otherwise, and the panel shows it as in use. A reservation does not lock Git, does not prevent manual `git` commands and does not protect anything on disk by itself; it serializes the manager's placement and removal path.

## Release and expiry

```ts
await ctx.worktreeManager.releaseReservation({
  path: worktreePath,
  id: placement.reservation.id,
  owner: dispatchId,
})
// first success: { released: true }; a retry or expired reservation: { released: false }
```

Release requires the matching `id` and `owner`; otherwise it throws `worktree-manager/reservation-mismatch`. A missing, consumed or expired reservation is not an error. Reservations are stored as local JSON in the manager's state directory (`worktrees/<path-hash>/reservation.json`), not inside the checkout, and survive a manager or DSH restart until their TTL elapses. Expired records are ignored immediately when read and are deleted lazily under the gate by a later reservation, entry, release or removal. An expired reservation does not need release before another Session enters or the worktree is removed.

## Dispatch sequence for an existing worktree

1. Pick an eligible row from `ctx.worktreeManager.list()` / `get_worktree()`: no `holders`, no `reservation`, not `missing`, and inspect `dirty` / `error` as needed. `list_worktrees` / `get_worktree` expose the same fields to an agent.
2. Create the Worker Session (the dispatch plugin owns this) and call `place({ path, owner, sessionId, label, parentPath? })`.
3. Start or resume the Worker with that Session's working directory set to the worktree by DSH's usual runtime path. On entry the access hook consumes the reservation and acquires the occupancy lease.
4. If dispatch is abandoned before entry, call `releaseReservation()` with the returned id and owner. If the Worker fails to start and the entry never happened, the same release frees the worktree.
5. When the Worker finishes and leaves the worktree, the normal lease is released; the worktree can be reused or removed subject to the regular dirty/locked checks.

If entry is attempted by a different Session while the reservation is active, DSH's working-directory operation fails with the structured `worktree-manager/reserved` error and the previous directory remains in force.

## New worktree placement

Creating a new worktree is still the DSH runtime's job:

- a new Session can request a worktree before its first turn (`ctx.worktrees.request(session, from, name)`); the runtime creates it at the first step and moves the Session into it;
- an existing Session can enter or leave one through the runtime's normal flows (`enter_worktree` / `exit_worktree` or the worktree tools).

After runtime creation, record ownership with `updateMeta({ path, parentPath })`, or have the dispatcher call `place()` only for an existing idle worktree. Do not create a reservation for a worktree that does not exist yet: `validateWorktreePath` refuses it; the runtime's pending request is the protection for a not-yet-created worktree.

## Logical parent ownership

`parentPath` is any existing canonical directory, typically the coordinator's own worktree or the repository's main checkout. It is stored in `WorktreeMeta` alongside status and note, shown in the expanded panel row, and returned by `list` / `list_worktrees`. It is independent of the Git base branch (`baseBranch`, `ahead`, `behind`, `merged`). Setting a missing directory, the worktree itself, or a parent that would create a cycle (A under B and B under A) throws `worktree-manager/invalid-parent` and leaves metadata unchanged. Passing `parentPath: null` clears it; omitting it leaves it untouched. `set_worktree_meta` accepts `parentPath` or `clearParent: true`.

## Error codes added for orchestration

| Code | Meaning | Details |
| --- | --- | --- |
| `worktree-manager/reserved` | An active reservation forbids this entry or removal | `path`, `reservation` |
| `worktree-manager/reservation-mismatch` | Release id or owner does not match the active reservation | `path`, `reservationId` |
| `worktree-manager/invalid-parent` | Parent is missing, is the worktree itself, or would form a cycle | `path`, `parentPath` |
| `worktree-manager/occupied` | A live holder exists when reserving; includes holder Session ids | `path`, `holders` |
| `worktree-manager/invalid-argument` | Missing or oversized owner/sessionId/label, invalid TTL, or malformed path | `message` |

Locking and reservations require the native POSIX `flock` binding (macOS/Linux). On other platforms inventory and metadata still work, while reserve/place/release, occupancy and removal report `worktree-manager/lease-unsupported` rather than falling back to an unsafe check.

## Current limits

- One active reservation per worktree; it is exclusive and not reentrant for a different Session or owner.
- No automatic candidate selection: the dispatcher chooses a path from inventory and handles `occupied` / `reserved` itself.
- Reservations cover existing linked worktrees on this machine; remote hosts and worktrees outside managed workspaces are not part of this API.
- Removal keeps branches and commits; branch deletion, merge/conflict prechecks and cleanup rules remain separate future work.
