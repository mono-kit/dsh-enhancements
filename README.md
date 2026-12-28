# DSH enhancements

**English** · [中文](README.zh.md)

Enhancement plugins, supporting libraries and developer tools for
[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), maintained in
one pnpm workspace.

## What is this?

The main user-facing product is **Side chat enhancements**, a DSH plugin bundle
that rounds out the official experimental **Side chat** plugin with automatic
titles, a closed-history menu, session activity indicators, install guidance,
compatibility/update UI and other Web refinements. The official Side chat plugin
must be installed and enabled in the same DSH profile; without it, the bundle
still loads and shows installation guidance.

The root is a private workspace and is not itself a plugin. Alongside the main
bundle it holds an independent updater hub, a worktree manager, three shared
libraries and two standalone developer tools. Every package under `packages/`,
`libs/` and `tools/` has its own version, README and release lifecycle.

## Quick start

Install the main bundle from DSH Web via **Plugins → Add plugin** using
`@monozx/dsh-sidechat-enhancements`, or run:

```sh
dsh plugin --profile web add @monozx/dsh-sidechat-enhancements
```

`web` is the profile name used in these examples; substitute your own. Reload
DSH, then confirm **Side chat enhancements** and **Side chat** are both enabled.
See the [package README](packages/dsh-sidechat-enhancements/README.md) for
features and real DSH screenshots.

Optionally, install the updater hub to get in-DSH install offers for whitelisted
bundles and compatible-update offers for other installed profile plugins:

```sh
dsh plugin --profile web add @monozx/dsh-enhancements-updater
```

Every updater action requires a click, and enable/disable/uninstall stay in
DSH's Plugins page. The hub embeds no enhancement bundle, and no enhancement
depends on it.

The worktree manager is an independent bundle for inspecting Git worktrees and
removing them safely while keeping branches:

```sh
dsh plugin --profile web add @monozx/dsh-worktree-manager
```

It requires DSH `^0.4.0-rc.1`; its lease and removal gates use native POSIX
`flock` (macOS/Linux).

Subagent Manager is an independent bundle that extends native DSH subagents:
it adds optional worktree placement through the worktree manager, durable
dispatch records, Agent Teams task binding, start entry points and extra
details on native Subagents rows:

```sh
dsh plugin --profile web add @monozx/dsh-subagent-manager
```

It requires DSH `^0.4.0-alpha.1` (rc.1 and later 0.4 releases are included).
Install the worktree manager as well to place subagents in existing idle
worktrees.

Selection annotations is an independent bundle for commenting on selected
assistant text without changing the composer draft:

```sh
dsh plugin --profile web add @monozx/dsh-selection-annotations
```

It requires DSH `^0.4.0-alpha.1`. DSH's native **Quote text｜Side conversation**
selection pill stays untouched; a separate `+` directly left of the first
selected character puts a numbered badge at the selection end and opens a
compact rounded comment pill **floating above the selected text** (294px wide,
about 36px tall). It has one circular arrow; hover it for `Enter` Add/Save and
`Cmd/Ctrl+Enter` Send help. Annotated text keeps only its numbered badge, with
no blue highlight layer; badges live in the transcript scroller and move
natively with the page. Hover a badge for its quote/comment preview, click it
to edit, and click outside the editor to dismiss it.
Committed annotations become saved cards **inside the top of the composer**;
the composer's own send arrow or Enter sends them with your typed prompt. Sent
annotations render as Codex-style feedback cards (comment title + quoted
excerpt), not as quote blocks.

## Compatibility

DSH version support is declared per bundle in its own `support.json`. The
workspace generator mirrors `dsh.supportedRange` into `engines.dsh`, which DSH
reads before installing, offering an update or loading the profile. Releases
outside that range are refused, and an installed bundle that rejects the
running DSH is skipped at startup. The supported ranges live in the
[side-chat bundle's support.json](packages/dsh-sidechat-enhancements/support.json),
the [worktree manager's support.json](packages/dsh-worktree-manager/support.json),
the [Subagent Manager's support.json](packages/dsh-subagent-manager/support.json) and the
[updater's support.json](packages/dsh-enhancements-updater/support.json).

Within its supported range, the side-chat bundle checks each feature's required
services and optional capabilities independently, so a missing API skips only
the affected feature. The updater hub is the deliberate exception to the
version gate: its support policy sets `dsh.runtimeProbed` and omits
`engines.dsh`, so it can still offer updates after another bundle is skipped.
See [architecture](docs/architecture.md#runtime-compatibility) for the full
policy.

## Repository layout

| Directory | Contents |
| --- | --- |
| `packages/` | DSH plugin bundles. Each has its own version, build, patch, Host/Client entries, and can be installed, enabled, disabled and removed independently. |
| `libs/` | Publishable generic npm libraries. They are not DSH bundles and do not carry the `enhancement` name. |
| `tools/` | Standalone npm tools and CLIs, independent of the DSH plugin packages. |
| `docs/` | Architecture, testing, compatibility testing, release and side-chat development notes. |
| `scripts/`, `upstream-ledger/` | Private maintenance scripts, plus the shared upstream gap ledger documentation and template. Ledger entries live in each owning package under `upstream-ledger/`. |
| `tests/` | Root-level test suites for the maintenance scripts and ledger checks. |
| `prototypes/` | Design prototypes, such as the worktree manager UI. They are not published workspace packages. |

## Packages

### Management

- [dsh-enhancements-updater](packages/dsh-enhancements-updater/README.md) — a
  small, runtime-probed install/update hub for installed DSH plugins. It checks
  every installed profile plugin that DSH reports as registry-updatable:
  whitelisted bundles from this repository get line-tag-based install/update
  offers, while other installed plugins get DSH's generic compatible-release
  candidate. Every action requires a click; enable, disable and uninstall stay
  in DSH's Plugins page.
- [dsh-worktree-manager](packages/dsh-worktree-manager/README.md) — cross-Session
  Git worktree inventory, uncommitted-change and merge risk, native occupancy
  leases, local status/notes, guarded removal that keeps branches, a Worktrees
  panel, a Session environment summary row and four agent tools.
- [dsh-subagent-manager](packages/dsh-subagent-manager/README.md) — extensions
  for native DSH subagents: `start_subagent` / `list_subagents` tools, durable
  SubagentRecord metadata, optional worktree reservation and starting `cwd`,
  optional Agent Teams task binding, extra details on native Subagents rows,
  sidebar badge/start action, composer trigger and New Subagent dialog.

### Enhancement bundle

- [dsh-sidechat-enhancements](packages/dsh-sidechat-enhancements/README.md) —
  the main plugin bundle. It adds automatic side-chat titles, a closed-history
  menu on the right-sidebar add button, session activity indicators, official
  Side chat install guidance and version status, a compatibility and updater
  panel, wider right-sidebar tabs and a Web macOS shortcut migration. These
  features ship as one bundle and degrade independently within its supported
  DSH range.
- [dsh-selection-annotations](packages/dsh-selection-annotations/README.md) —
  select settled text in an assistant reply to add a comment. A 20px `+`
  directly left of the first selected character puts a blue numbered badge at
  the selection end and opens a compact Codex-style comment pill floating above
  the selected text. The pill has one circular arrow; hovering it reveals Add/Save
  on Enter and Send on Cmd/Ctrl+Enter, with no Add/Send buttons. Committed
  annotations appear as numbered cards inside the top of the composer; clicking
  one first scrolls to its numbered badge, then reopens its comment pill. Only
  numbered badges remain on annotated text (no blue highlight layer); they
  scroll natively with the transcript, show a content popup on hover, and open
  the editor when clicked. Clicking outside the editor hides it. The composer's
  native send arrow or Enter carries saved annotations with the typed prompt in
  one message, or sends
  annotations alone when the prompt is empty. `Cmd/Ctrl+Enter` on the arrow
  quick-sends them without touching the composer draft. DSH's native Quote
  text / Side conversation actions stay untouched. Sent annotations display as
  Codex-style feedback cards inside the user message, not as quote blocks.

### Libraries

- [@monozx/dsh-compat](libs/dsh-compat/README.md) — DSH-shaped runtime
  compatibility wrappers, capability checks and a status store, plus a
  zero-config build helper. The unified plugin build wraps every named `apply`
  export so feature source keeps using standard DSH APIs.
- [@monozx/dsh-release](libs/dsh-release/README.md) — reads npm metadata and
  package files directly to find the newest plugin release whose own
  `support.json` accepts the running DSH version, orchestrates self-updates
  through DSH Plugin Manager and carries per-plugin update receipts.
- [@monozx/dsh-notices](libs/dsh-notices/README.md) — notice centers and
  multi-source instance/order management, reusable notice and update-warning
  policy (dismissal-aware background checks and update feedback), and a React
  UI entry with the generic notice host and compatibility/update panel.

### Tools

- [@monozx/dsh-compat-matrix](tools/dsh-compat-matrix/README.md) — real-DSH
  compatibility test runner and PR evidence publisher. It resolves each
  package's `support.json`, boots isolated versioned DSH Web clients, runs
  Playwright scenarios against a deterministic local model, and publishes the
  result summary to pull requests.
- [@monozx/dsh-typegen](tools/dsh-typegen/README.md) — shared developer CLI
  that reads one package's own `types.config.json` and generates its `types/`.
  Its TypeScript source lives under `src/`; the executable entry is the
  separately built `lib/` output.

## Development

Use Node.js 22 (the version CI runs) and pnpm 11.28.5 (pinned by `packageManager`
in the root `package.json`). Run these commands from the repository root:

| Command | What it does |
| --- | --- |
| `pnpm install` | Install the workspace dependencies. |
| `pnpm run build` | Generate compat wiring and `engines.dsh`, build the type generator, then build every package. |
| `pnpm run typecheck` | Generate compat wiring, build the type generator, then type-check every package. |
| `pnpm test` | Verify every package has a test script and `tests/` suites, then run every package's tests. |
| `pnpm test:affected` | Run tests for changed packages and their transitive dependents (`--base <ref>` to compare against a branch, `--list` to preview). |

Target one package with pnpm's filter, for example:

```sh
pnpm --filter @monozx/dsh-sidechat-enhancements run build
```

To load the side-chat bundle from this checkout into DSH:

```sh
dsh plugin --profile web add ./packages/dsh-sidechat-enhancements
```

All root orchestration scripts live in [package.json](package.json). See the
documents below for testing, compatibility, release and upstream-ledger
workflows.

## Documentation

- [Architecture](docs/architecture.md) — package boundaries, runtime
  compatibility, build-time wrapping and workspace conventions.
- [Testing strategy](docs/testing.md) — test layers, affected-package rules,
  shared-library coverage and upstream-ledger retirement workflow.
- [Real-DSH compatibility testing](docs/compatibility-testing.md) — how the
  compatibility matrix resolves targets, runs scenarios and publishes PR evidence.
- [Releasing workspace packages](docs/releasing.md) — release planning,
  changelog rules, tag conventions and npm publishing.
- [Side chat enhancements: development notes](docs/sidechat-development.md) —
  build, tests, release, layout, localization and upstream updates for the main bundle.
- [Upstream gap ledger](upstream-ledger/README.md) — shared documentation and
  template; entries live beside each owning package's code under
  `<package>/upstream-ledger/`.

## License

MIT © mono-kit contributors. See [LICENSE](LICENSE).
