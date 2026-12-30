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

## [0.1.1](https://github.com/mono-kit/dsh-enhancements/compare/dsh-worktree-manager@0.1.0...dsh-worktree-manager@0.1.1) - 2026-12-30

### Compatibility

- Validate the uiConversation text-rule service ([fd5b49b](https://github.com/mono-kit/dsh-enhancements/commit/fd5b49bf2415e690ae9e6a5e87a85433dc453361))

## [0.1.0](https://github.com/mono-kit/dsh-enhancements/releases/tag/dsh-worktree-manager@0.1.0) - 2026-12-28

### Added

- **worktree-manager:** Show holder on in-use rows ([cf8fa88](https://github.com/mono-kit/dsh-enhancements/commit/cf8fa88a3e070418322e35d9f880bc9dd7706a47))
- **worktree-manager:** Clarify occupancy and manual label hierarchy ([c29ed08](https://github.com/mono-kit/dsh-enhancements/commit/c29ed0859d37a47f506ef16fc0c83dd82a82be43))
- **worktree-manager:** Add cross-session manager ([1e2944a](https://github.com/mono-kit/dsh-enhancements/commit/1e2944a07b9deb35711d1b7644c0de33d03ca2e3))

### Fixed

- **worktree-manager:** Harden lease safety ([d47f5f3](https://github.com/mono-kit/dsh-enhancements/commit/d47f5f3db088ac289799f5a06cc65a4c2c6f7207))
- **worktree-manager:** Reserve title slot when list is empty ([4efc59c](https://github.com/mono-kit/dsh-enhancements/commit/4efc59c94b6127a679466f9c3b90d000cbdb2d54))
- **worktree-manager:** Keep repo titles stable across filters ([473c254](https://github.com/mono-kit/dsh-enhancements/commit/473c254b7894de31aa2e89080756ec4ee4e17631))
- **worktree-manager:** Remove repo headings from the list ([cdde4ab](https://github.com/mono-kit/dsh-enhancements/commit/cdde4ab240da291d846a91a730c22538015bfa5c))
- **worktree-manager:** Stabilize tab layout across filters ([85ec5bf](https://github.com/mono-kit/dsh-enhancements/commit/85ec5bfc62d9e022b881e00e33b3850143a4bcbd))
- **worktree-manager:** Polish dialog and select styling ([15281ca](https://github.com/mono-kit/dsh-enhancements/commit/15281cae0f0cd1119a5b7573756674554b4d5aba))
- **worktree-manager:** Tolerate rows from a legacy Host ([621ca69](https://github.com/mono-kit/dsh-enhancements/commit/621ca69714500bd1301cf00ff88c048656cfb32e))

### Documentation

- **worktree-manager:** Update changelog ([e497fb1](https://github.com/mono-kit/dsh-enhancements/commit/e497fb1a5f0e34a363ff4575300279488a5287e7))
