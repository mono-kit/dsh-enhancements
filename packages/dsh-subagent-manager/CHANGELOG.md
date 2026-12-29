# Changelog

All notable changes to `@monozx/dsh-subagent-manager` are documented in this file.

## [Unreleased]

- Fix the Client HTTP API in real DSH Web: register the route when the
  optional `webServer` service becomes available instead of sampling it once at
  service init. A missed registration fell through to DSH's GET-only `/plugins`
  static bundle route and returned 405 for every API call. Add a regression
  test and a real-DSH compatibility scenario covering host and UI features.
- Add automatic task lifecycle: plugin-owned `taskStatus` transitions from
  native `subagent/start` / `subagent/end`; Agent Teams tasks are auto-assigned,
  completed, deleted on failure/cancel, and cleaned up when startup fails.
  Store `resultSummary`, `stopReason` and error on the record; remove the old
  "claim it yourself" instruction from the initial brief.
- Add `stop_subagent`, `retry_subagent` and `archive_subagent` tools plus
  matching Host API routes and native Subagents hover-detail actions. Keep the
  live `SubagentActivation` handle for hard stop; retry links `retryOf` and
  increments `attempt`; archived records stay readable but leave list views.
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
