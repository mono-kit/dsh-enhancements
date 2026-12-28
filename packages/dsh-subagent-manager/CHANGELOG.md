# Changelog

All notable changes to `@monozx/dsh-subagent-manager` are documented in this file.

## [Unreleased]

- Rename the bundle to `@monozx/dsh-subagent-manager` and unify on DSH's native
  subagent concept: `start_subagent` / `list_subagents` tools,
  `SubagentRecord` store and `ctx.subagentManager`. There is no separate
  role or duplicate list; the native Subagents activity is the single list.
- Add optional worktree placement through `dsh-worktree-manager` (reserve before
  start, release on failed startup) and optional Agent Teams shared-task binding.
- Enrich native Subagents row hover details with SubagentRecord state, worktree,
  shared task and dispatch id via the `subagents` details slot; add an active
  record badge, Session-row hover start action, composer `+ Subagent` trigger and
  a New Subagent overlay.
- Expose an owner-authenticated same-origin Client API (`list` / `start`) and
  poll from the Client store.
- Mount Host and Client through `@monozx/dsh-compat`; add package-owned upstream
  ledger entries and pins.
- Target DSH `^0.4.0-alpha.1` (rc.1 and later 0.4 releases included). Pass the
  real `subagents.getProvider` receiver correctly and strip `undefined` keys
  before returning tool results as lossless JSON.
