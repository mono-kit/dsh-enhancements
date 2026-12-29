# Real-DSH compatibility testing

Unit tests prove the compatibility wrappers and feature logic against declared
shapes. The compatibility matrix adds the missing layer: each package's current
build is loaded into real DSH Web clients across the DSH releases its own
`support.json` accepts.

The matrix is intentionally not a single repository-wide DSH version. A package
owns its support policy and its scenarios; the root owns the shared launch,
browser and reporting machinery.

## Components

| Path | Role |
| --- | --- |
| `packages/<name>/support.json` | The package's DSH support range, validated baseline and required companion plugins. |
| `packages/<name>/tests/dsh/**/*.spec.mjs` | Package-owned scenarios: locators, interactions, assertions and screenshot labels. |
| `tools/dsh-compat-matrix/src/matrix.mjs` | Resolves the support policy to concrete DSH and companion-plugin versions. The public package copies `src/` to `lib/` at build time. |
| `tools/dsh-compat-matrix/src/runner.mjs` | Creates a temporary `DSH_HOME`, installs the exact target CLI/plugins, starts the Web client, runs Chrome scenarios and collects evidence. |
| `tools/dsh-compat-matrix/src/mock-llm.mjs` | Deterministic local OpenAI-compatible provider used only in the temporary test profile. |
| `tools/dsh-compat-matrix/src/report.mjs` | Writes `report.json`, `summary.md`, `report.html` and a PR-ready `summary.png`. |
| `tools/dsh-compat-matrix/src/publish.mjs` | Publishes the summary image to the public `ci-artifacts` branch and creates/updates one PR comment. |

Only packages with a `support.json` enter the matrix. DSH-independent libraries
and tools stay in the normal unit suite. To bring a new enhancement package
into the matrix, add its `support.json` and at least one `tests/dsh/**/*.spec.mjs`
scenario.

## Running locally

```sh
# Unit tests for resolution, reports and publisher helpers
pnpm run test:matrix

# Build current packages and run PR-profile targets (baseline + newest supported)
pnpm run test:dsh-compat -- --package @monozx/dsh-sidechat-enhancements

# Run every published DSH release in supportedRange
pnpm run test:dsh-compat -- --profile full

# Investigate one exact target without resolving a range
pnpm run test:dsh-compat -- --dsh 0.4.0-rc.1 --slow-ms 5000

# Verify graceful degradation on intentionally unsupported targets
pnpm run test:dsh-compat -- --profile negative
```

Useful options:

- `--profile pr` keeps the declared baseline and the newest published version in
  `supportedRange`; `--profile full` runs every published version in the range.
- `--profile negative` reads each package's optional `tests/dsh/targets.json`
  and runs only scenarios with `scope: 'unsupported'`. If `--dsh` is supplied
  without this profile and falls outside `supportedRange`, the target is also
  treated as negative. Unsupported results never count as supported evidence.
- `--dsh <version>` overrides version resolution for a local investigation.
- `--scenario <id>` filters package scenarios.
- `--out <dir>` chooses the evidence directory (default `.cache/dsh-compat/out`).
- `--skip-build` reuses the current `lib/` output; normal runs build selected
  packages first.
- `--keep-temp` keeps temporary DSH homes for debugging.

The runner never uses the `dsh` binary on `PATH` for a target. It invokes
`@deepseek-ai/dsh@<target>` through npm's cache and gives every target its own
`DSH_HOME`, temporary web profile, loopback port and browser context. It never
reads the real `~/.dsh` profile or credentials.

The model is always the local deterministic mock. The DSH Host, Client,
official plugins and the package under test are real.

The generated profile also pins `workspace-controller.documentsDirectory` to
`<DSH_HOME>/Documents`. DSH therefore creates its first-use default Workspace
inside the temporary home even on CI runners without a configured system
Documents directory, leaving the chat composer ready for scenarios and never
touching the real user directory.

## Scenario contract

`support.json` owns the DSH version and companion-plugin policy. Put real DSH
scenarios under the package's normal `tests/` directory. An optional
`tests/dsh/targets.json` names intentionally unsupported DSH test targets:

```text
packages/<name>/
  support.json
  tests/
    *.spec.ts, *.spec.tsx     # existing Vitest unit tests
    dsh/
      *.spec.mjs             # real DSH client scenarios, run by this CLI
      targets.json           # optional: {"negative": ["0.4.0-alpha.1"]}
```

The existing Vitest configs include only `tests/**/*.spec.ts` and `.spec.tsx`,
so `.spec.mjs` files under `tests/dsh/` stay in the normal test directory
without being executed by unit tests. The CLI recursively discovers
`tests/dsh/**/*.spec.mjs` (and `.spec.js`).

Each scenario default-exports:

```js
export default {
  id: 'activity',
  feature: 'activity',
  scope: 'supported',        // supported (default), unsupported or all
  timeoutMs: 150000,
  async run({ page, screenshot, note, slowMs }) {
    // Use accessible locators and actual user interactions.
    await screenshot('01-pending', 'Pending question: inline hint only')
    note('What this step proved')
  },
}
```

The context also carries `target`, `packageInfo`, `mock`, `outDir` and
`screenshotsDir`. `screenshot(id, label)` saves a full-viewport PNG under the
run's target directory and returns its report-relative path.

Negative targets belong in `tests/dsh/targets.json`, never in `support.json`.
They are test probes only and do not widen the published support range. A
scenario with `scope: 'unsupported'` runs only on those targets and normally
asserts warnings, disabled features or other graceful-degradation behavior.

Guidelines:

- Assert user-observable behavior and feature activation; not just that a page
  loads. A built-in component can look correct while this package's feature was
  skipped by compat probing.
- Prefer accessible roles/labels and public DOM hooks owned by the feature.
  Do not make pixel/golden diffs the primary pass criterion; CSS and layout may
  change for legitimate reasons. Screenshots are primarily evidence and
  diagnosis.
- Wait for semantic states or locators with bounded timeouts; avoid fixed sleeps
  except small settle windows after selecting a tab or reloading.
- The runner fails a scenario on any uncaught page error or console error.
- Use the mock markers (`[MOCK:QUESTION]`, `[MOCK:SLOW]`, `[MOCK:UNREAD]`,
  `[MOCK:APPROVAL]`, `[MOCK:SUBAGENT]`) only through real model/turn flows. Do
  not inject private client state to fake a feature result. `[MOCK:SUBAGENT]`
  makes the coordinator invoke one real `start_subagent` tool for its task
  (directly on earlier targets, through `run_code` → `tools.start_subagent` on
  Agent Mode targets); later wakeups (for example after Stop or completion) do
  not relaunch it.

## Support policy resolution

`support.json` remains the single policy source used by release selection and
the matrix:

```json
{
  "dsh": { "baseline": "0.4.0-rc.1", "supportedRange": "^0.4.0-rc.1" },
  "requiredPlugins": {
    "@deepseek-ai/dsh-client-ui-sidechat": { "minimumVersion": "0.4.0-rc.1" }
  }
}
```

The resolver lists published `@deepseek-ai/dsh` versions, keeps those accepted
by `supportedRange`, and sorts them semantically. A companion plugin version is
chosen no newer than its DSH target and no older than the declared minimum,
preferring an exact same-version release. This avoids an accidental 0.4 plugin
on a 0.3 host and avoids a full cross product of plugin versions.

The runner packs the target package together with its transitive workspace
dependency closure. Temporary tarballs have their `@monozx/*` dependency ranges
rewritten to local `file:` URLs, so the matrix tests the current workspace code
even when an internal library version has not been published yet.

## CI and PR evidence

`.github/workflows/ci.yml` has a separate `dsh-compat` job:

- pull requests and pushes run the `pr` profile: declared baseline + newest
  supported release;
- the daily scheduled run (and manual dispatch) runs the `full` profile: every
  published release in `supportedRange`;
- the job builds current packages, runs the scenarios, uploads
  `dsh-compat-evidence` (`report.json`, `summary.md`, `report.html`,
  `summary.png`, screenshots) for 14 days, and exits non-zero on any failed
  result.
- a separate `dsh-compat-negative` job runs `--profile negative` and uploads
  `dsh-compat-negative-evidence`. Its results are separate from the supported
  matrix and are not included in the PR summary image.

The test job has read-only repository permissions. A separate
`.github/workflows/dsh-compat-pr-comment.yml` runs after the `CI` workflow from
the trusted default branch via `workflow_run`, with `contents: write`,
`pull-requests: write` and `actions: read`. It downloads the artifact, copies
`summary.png` / `report.json` / `summary.md` to the `ci-artifacts` branch under
`pr-<number>/<run-id>/`, and upserts one bot-managed PR comment containing the
inline image and detailed results. The `ci-artifacts` branch is created on the
first publish if it does not exist. Git smart HTTP authenticates with the
workflow token as an `x-access-token` Basic credential; the checkout keeps
credentials out of the trusted default-branch worktree, and the temporary
evidence repository uses the header only for its fetch and push commands.

Because `mono-kit/dsh-enhancements` is public, the comment can embed a public
`raw.githubusercontent.com/.../ci-artifacts/.../summary.png` URL. For a private
repository, raw URLs are not publicly renderable in PR comments and this step
would need an authenticated image host or a rendered artifact link instead.

The publisher never checks out or executes PR code with write permissions. If
the artifact is missing (for example, the matrix job failed before uploading),
it still updates the PR comment with a failure notice.

## Current coverage

`@monozx/dsh-sidechat-enhancements` has five real-DSH scenarios under
`tests/dsh/`:

- `activity`: pending question is an inline hint; running overrides unread;
  background completion shows unread on the row and tab; reload suppresses the
  legacy unread reminder.
- `auto-title`: the official default title changes to the model-generated title
  after the first sidechat message; right-sidebar tabs keep the 136px minimum
  width refinement.
- `closed-history`: closing a used sidechat tab leaves it available in the
  add-tab history menu, and selecting the row reopens it.
- `install-guide` (also covers `notices`): the Plugins detail page renders the
  official Side chat panel and the DSH compatibility panel, and a supported
  target shows no unavailable-feature notice.
- `shortcut`: a macOS browser context (`navigator.platform = MacIntel`) receives
  the one-shot `web:macos` adaptation; `dsh.keybindings.v1` stores `sidechat.new`
  as `Semicolon` with Shift. The one-time notice offers edit and undo; Edit
  opens the bundle settings section with the recorder focused, the switch
  persists off without reverting the key, and restoring the official shortcut
  then reloading does not adapt it again.
- `notices-unsupported` (`scope: 'unsupported'`, configured in `targets.json`):
  on DSH `0.4.0-alpha.1` the out-of-support warning shows the running version
  and declared support, and dismissing it persists across reload. Negative
  targets install only the package under test: companion plugins may not publish
  a build for that intentionally unsupported DSH line. The temporary profile
  grants DSH's exact-version exemption before installing the package under test,
  so the unsupported-range advisory path can be exercised despite `engines.dsh`.

`@monozx/dsh-enhancements-updater` is runtime-probed and omits `engines.dsh`. Its
`enhancements-hub` and `enhancements-hub-no-line-release` scenarios have
`scope: 'supported'`, and its `support.json` sets `dsh.runtimeTargets` to
`0.3.0-rc.2` and `0.4.0-rc.1`. The default PR and full matrix profiles therefore
run both scenarios on both lines without a manual `--dsh`.

These scenarios do not depend on whether the public npm registry already has a
`dsh-<major>.<minor>` release. Each starts a temporary local npm registry, points
the isolated profile's `.npmrc` at it, and serves deterministic installable DSH
bundle fixtures:

- `enhancements-hub` publishes the running line's dist-tag and intercepts the
  browser's registry lookup to read the same fixture. It asserts that the overlay
  renders the whitelisted sidechat entry's install action, then:

- breaks the temporary profile's pnpm workspace and clicks Install, asserting the
  overlay shows `Action failed:` and keeps the Install action for retry;
- restores the profile and clicks Install again, waits for the success note and
  verifies the fixture version is installed in the profile manifest and the
  sidechat bundle appears on DSH's native Plugins page;
- includes a newer historical fixture release whose manifest has no `engines.dsh`;
  DSH's generic version listing would accept it, but the line tag still names the
  installed release, so the updater must not offer that historical build.
- installs the non-whitelisted `dsh-plugin-message-history@1.0.5` fixture, reloads,
  asserts the overlay shows the package-name row with an Update action from DSH's
  generic candidate, and clicks that Update (the old fixture is not enabled or
  loaded). The same local registry serves the compatible `2.0.0` fixture and the
  test verifies it is installed.

- `enhancements-hub-no-line-release` is the separate smoke scenario for absence:
  its local registry serves no `dsh-<major>.<minor>` tag for the whitelisted
  sidechat package. The scenario waits until the hub has actually requested the
  registry metadata, then asserts that no overlay appears.

`@monozx/dsh-worktree-manager` has one real-DSH scenario,
`worktree-manager`. Its fixture creates a Git repository inside the temporary
profile's default workspace and real linked worktrees in clean, dirty and
missing states. The scenario opens the Worktrees panel, asserts all three rows,
saves a note, confirms deletion of the dirty worktree only after checking the
explicit confirmation box, cleans the missing registration through the cleanup
dialog, and captures the panel, dialog and success evidence. Lease occupancy
and the Session environment summary row are exercised by real Git/native-lock
Host tests and Client component tests; they do not yet have a real-Web
end-to-end scenario.

Unit tests in `tests/hub.spec.ts` and `tests/hub-ui.spec.tsx` cover update success
and failure, a new version appearing while dismissed, registry tag lookup failures,
and the line-tag check that prevents a newer-but-incompatible release from being
offered just because its old manifest lacks a generated engine gate.

`tools/dsh-compat-matrix/tests/coverage.test.mjs` enforces the coverage gate:
every feature declared in a runtime package's generated `compat.client.ts` or
`compat.host.ts` must be covered by a `tests/dsh/**/*.spec.mjs` scenario's
`feature` or `covers` entries from a supported (or all) scenario. A
`scope: 'unsupported'` scenario does not satisfy this positive coverage gate.
Adding a new compat feature without a real-DSH scenario fails `pnpm test`. A
new DSH release inside a package's range automatically appears in the scheduled
full matrix.
