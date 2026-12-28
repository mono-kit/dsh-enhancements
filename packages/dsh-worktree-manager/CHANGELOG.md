# Changelog

All notable changes to `@monozx/dsh-worktree-manager` are documented in this file.

## [Unreleased]

- Add dispatch-facing placement for existing worktrees: `place()` / `reserve()`
  and `releaseReservation()` on `ctx.worktreeManager`. Reservations are durable
  for a TTL (default five minutes, max 24 hours), block removal and entries by
  other Sessions, and are consumed when the reserved Session enters.
- Add logical parent ownership to worktree metadata (`parentPath`, `place()` and
  `set_worktree_meta`), validated for missing, self and cyclic parents and kept
  independent of the Git base.
- Show reservations and the logical parent in the Worktrees panel; a reserved
  worktree cannot be deleted from the panel until released or expired.
- Add the worktree manager bundle: cross-Session Git worktree inventory, dirty/merge
  risk, native `flock` occupancy leases, local status/notes, guarded removal,
  four agent tools, a Worktrees panel and a Session environment summary row.
