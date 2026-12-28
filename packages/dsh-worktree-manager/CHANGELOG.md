# Changelog

All notable changes to `@monozx/dsh-worktree-manager` are documented in this file.

## [Unreleased]

- Highlight `In use` worktree rows with a success-tinted surface and left
  accent, show the actual lease-holding Session as a clickable chip beside the
  usage pill, and separate holder Sessions from other linked Sessions in the
  expanded details.
- Keep a reservation active until the reserved Session's working-directory
  commit succeeds, so a failed entry no longer consumes the dispatcher's claim.
- Serialize logical-parent validation and metadata writes in-process and across
  managers sharing the state directory, preventing concurrent opposite
  assignments from creating a parent cycle.
- Publish `set_worktree_meta` and `remove_worktree` Agent-tool mutations through
  the service inventory refresh so open panels and environment rows update live.
- Canonicalize Session working directories before worktree association, and
  keep the enclosing linked-worktree lease for Sessions inside a nested
  ordinary Git repository.
- Mount the Host service and Client UI through `@monozx/dsh-compat` from a
  generated compat manifest; `uiWorkspace` is optional so the panel degrades
  without session navigation instead of failing to load.
- Add three package-owned upstream ledger entries with explicit 0.4.0-rc.1
  pins: cross-session inventory and guarded removal, occupancy leases, and
  placement reservations with logical parent ownership.
- Let repository group titles disappear normally when a filter has no matches,
  but reserve the title slot (an 18px line plus its 6px gap) above the empty
  state card. The card then starts at the same vertical position as the list
  card does when rows are present, so the height does not jump.
- Stabilize the filter tabs when switching between populated and empty
  filters: active and inactive tabs keep the same weight and tabular numerals,
  and the panel reserves its scrollbar gutter so the row and content width no
  longer shift. The real-DSH scenario now asserts every tab's geometry before
  and after an empty-filter round trip.
- Fix Worktrees panel polish issues: use a custom chevron with dedicated
  padding in the workspace and status selects; use DSH's modal mask and raised
  layer tokens so delete dialogs and toasts stay readable in the dark theme;
  keep the checking state in the confirm button so the dialog height does not
  jump when the fresh check completes.
- Separate computed occupancy from manual labels in the Worktrees panel: the
  row now shows a colored `In use` / `Reserved` pill (or a quiet `Idle` state)
  before system risk and the muted manual status tag, and the expanded detail
  groups editable status/note under a `My labels` divider below system facts.
- Fix the Worktrees panel crashing when it expands a row returned by a Host
  process still running an earlier local build without the `reservation` field.
  The Client now fills the missing field at the API boundary and treats it as
  absent in row rendering and ordering, so a newer Client bundle works with a
  legacy Host until DSH reloads the plugin.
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
