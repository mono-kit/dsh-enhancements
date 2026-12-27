# Side chat enhancements: development notes

Maintainer notes for [`packages/dsh-sidechat-enhancements`](../packages/dsh-sidechat-enhancements/README.md).
The package README documents the bundle's own features; workspace setup, build,
release, layout, localization and upstream-update notes live here.

Node.js and pnpm are required. Run these commands from the repository root; they
apply to the workspace packages. To run one for only this package, prefix it with
`pnpm --filter @monozx/dsh-sidechat-enhancements`.
The type generator installs the pinned official declaration graph from
`types.lock.json` on its first run.

| Command | What it does |
| --- | --- |
| `pnpm install` | Install dependencies. |
| `pnpm run build` | Generate types, then build the package's `lib/index.js` and `lib/client.js`. |
| `pnpm run typecheck` | Generate types, write the CSS shim, then type-check Client, tests, and Host. |
| `pnpm test` | Run the package's complete Vitest capability suite (no empty-suite pass). |
| `pnpm run watch` | Rebuild `lib/client.js` in watch mode. |
| `pnpm run gen:types` | Regenerate `types/` from `types.config.json` using the committed `types.lock.json` through `npm ci`. |
| `pnpm run gen:types:lock` | Resolve fresh upstream versions from the registry, update `types.lock.json`, then regenerate `types/`. |
| `pnpm run check:types` | Install the lockfile into a temporary tree, regenerate types, and compare with `types/`. |
| `pnpm run check:upstream` | Validate the [upstream gap ledger](../upstream-ledger/README.md); fails when a target version changed since its entry was verified. |

The package also owns real-DSH Playwright scenarios under
`packages/dsh-sidechat-enhancements/tests/dsh/*.spec.mjs` (activity, auto-title,
closed-history, install-guide and shortcut). They are not part of `pnpm test`; run
them from the repository root with
`pnpm run test:dsh-compat -- --package @monozx/dsh-sidechat-enhancements`. The runner
resolves isolated real DSH Web clients from the package's [`support.json`](../packages/dsh-sidechat-enhancements/support.json)
with a deterministic local mock model; see [real-DSH compatibility testing](compatibility-testing.md).

`lib/` is committed so the repository can be installed directly.
After changing `src/`, run `pnpm run build`, then refresh the DSH page or restart the profile as needed.
Only `build` rebuilds the Host half; `watch` covers the Client.

## Manually testing the DSH warning dismissal

`pnpm run watch` builds the Client with the development-only console helper `globalThis.__dshSidechatDev`. A one-off development build can use `DSH_SIDECHAT_DEV=1 pnpm --filter @monozx/dsh-sidechat-enhancements run build`; `pnpm run build` without that variable is a production build and exposes no helper.

```js
__dshSidechatDev.getWarningDismissal() // the persisted record, including both versions
__dshSidechatDev.clearWarningDismissal() // remove it, then reload the page
location.reload()
```

Without the helper, remove the same `sidechat-enhancements:dsh-warning-dismissal`
key from `localStorage` in the browser's storage inspector and reload. Dismiss the
warning, reload once to confirm it stays hidden, then edit the record's `dshVersion`
(or `pluginVersion`) and reload to confirm it returns. Disabling and re-enabling the
bundle in Plugins should also clear the record through bundle teardown.

## Releasing the package

Releases use the monorepo-level command from the repository root; see
[the workspace release guide](releasing.md) for the changelog, tag, and Trusted
Publisher details. Run from a clean `main` that is in sync with `origin/main`:

```sh
pnpm release dsh-sidechat-enhancements patch   # or minor / major / exact x.y.z; add --dry-run to preview
```

The command updates `package.json` and `CHANGELOG.md`, runs release checks and
build, commits the package changes, creates the package-scoped tag
`dsh-sidechat-enhancements@<version>`, and pushes `main` plus the tag atomically.
New releases use the package-scoped tag format; the legacy `v0.3.x` tags remain
only in history as the migration baseline.

The pushed tag runs [`.github/workflows/release.yml`](../.github/workflows/release.yml),
which publishes that package version, sets the DSH line dist-tag, verifies a clean
registry install, and creates or updates the GitHub Release from the generated
changelog section.

## Project layout

Inside `packages/dsh-sidechat-enhancements/`:

```
src/index.ts              Host entry
src/auto-title/           Host automatic title: default matcher, provider lookup, boundary refresh, retries
src/compat.manifest.ts    Per-feature policy, required services and capability contracts
src/client/               Client entry, locales, shortcut migration
src/client/sidechat/      Closed-history plus menu, activity indicators, popup adapter and tab-width styles
src/client/popup-menu/    Shared inline-editable popup row list
src/client/install-guide/ Setup guide, Plugins panel, compatibility/update adapter and guide-entry card
src/client/notices/       Sidechat notice-center binding and shared-policy/UI adapters
tests/                    Vitest specs and the browser primitives stub
tests/dsh/                Real-DSH Playwright scenarios run by the compatibility matrix
locale/                   Plugin Manager metadata, UI messages and notices, one JSON per language
lib/                      Built artifacts, committed
types/                    Generated declarations (gitignored)
scripts/                  CSS-module shim
docs/screenshots/         README screenshots and DSH 0.3 activity verification captures
```

The package depends on the workspace libraries
[`@monozx/dsh-notices`](../libs/dsh-notices/README.md) (shared notice manager,
warning/update policy and UI components),
[`@monozx/dsh-release`](../libs/dsh-release/README.md) (shared DSH/npm release
lookup, self-update and update receipts) and
[`@monozx/dsh-compat`](../libs/dsh-compat/README.md) (shared runtime compatibility
checks and generated wrapper build helper). The shared TypeScript type generator
is [`@monozx/dsh-typegen`](../tools/dsh-typegen/README.md).

Each feature is self-contained and mounted through one function marked
`@compat-feature`: `applySideChatAutoTitle(ctx)` on the Host;
`mountInstallGuide(ctx)`, `mountClosedHistory(ctx)`, `mountSidechatActivity(ctx)`,
`mountNotices(ctx)` and `installSidechatShortcutSetting(ctx)` on the Client. The
Host and Client `apply` functions pass their generated compat definitions to
`runCompat` (the Client also supplies the shared compat status store);
`src/compat.manifest.ts` is the single source for each feature's optional policy,
required services and capability contracts. Run `pnpm run gen:compat` from the
repository root after changing the manifest; CI's `check:compat` rejects stale
generated files (`src/compat.host.ts` and `src/client/compat.client.ts`).
The Host configuration row is `@monozx/dsh-sidechat-enhancements`; the Client bundle
is served from `./client`.
`lib/client.js` uses DSH's closure-factory format
(`window.__ModuleLoader__.load({ id, factory, meta })`): `react`, `react-dom`, and
`@deepseek-ai/dsh-client-ui-primitives/client` resolve from the browser module
table, while the rest of the Client code, CSS Modules included, is bundled.
The Host half is a plain ESM module.

The installation guide is self-contained in `src/client/install-guide/`, reached
through the single entry `startInstallGuideFeature(ctx, t)`. Its state
classification and presentation remain within that directory, so changes to other
features cannot affect its mounting or visibility.

## Build and type generation

- `pnpm run gen:types` runs `dsh-typegen --package .` from the shared
  [`@monozx/dsh-typegen`](../tools/dsh-typegen/README.md) tool.
  The tool is developed in TypeScript under `src/` and its `bin` runs the built
  `lib/` artifact. It reads this package's `types.config.json` and committed
  `types.lock.json`, installs the lockfile with `npm ci` into a temporary project at
  `.cache/types-work`, copies the declaration closure to `types/node_modules/`, and
  writes a facade at `types/index.d.ts` plus the resolution manifest at
  `types/versions.json`.
  `types/` and `.cache/` are gitignored; another package can keep its own config,
  pins and lockfile. A missing or stale lockfile fails normal generation instead of
  silently resolving new transitive versions. Use `pnpm run gen:types:lock` only
  after intentionally changing `types.config.json`; review and commit the updated
  `types.lock.json` with the pin change.
- The generated `types/` also drive TypeScript checking of every official surface
  the bundle uses.
  `tests/stubs/primitives-client.ts` stands in for the browser-provided Primitives
  module in Node tests.
  `src/client/locales.ts` and all CSS Modules feed the Client build; the CSS Modules
  plugin (`tsdown.css-modules.ts`) emits hashed class names and the stylesheet
  metadata the renderer installs.

## Updating for a new DSH / Side chat release

0. Run `pnpm run check:upstream`. It lists entries whose `verified` version no longer
   matches the package's `types.config.json`. Review each `probe`: update `verified`
   if the gap is still present; if the official capability exists but does not meet
   `ux.retireBar`, keep the entry and record `officialCoverage`, `ux.officialShortfall`,
   `keepReason` and `recheckWhen` rather than retiring on feature parity alone; retire
   only after deleting the code and dedicated tests listed under `tests`, setting
   `tests: []`, and recording `retiredIn` plus `retirement` (with `parityEvidence`
   for `upstream-experience-parity`). See the [upstream gap ledger](../upstream-ledger/README.md)
   and the [testing strategy](testing.md).
1. Update `dsh.baseline` and `dsh.supportedRange` in
   [`support.json`](../packages/dsh-sidechat-enhancements/support.json) for the new
   DSH release line, and bump the versions in
   [`types.config.json`](../packages/dsh-sidechat-enhancements/types.config.json) to
   the same release (`@deepseek-ai/dsh-*` packages normally share the DSH version;
   `@deepseek-ai/cordis` follows its own line).
   Update any matching dev dependency in
   [`package.json`](../packages/dsh-sidechat-enhancements/package.json), such as
   `@deepseek-ai/dsh-client-ui-primitives`. Run `pnpm run gen:engines` (also part of
   `pnpm run build`) so the bundle's `engines.dsh` mirrors the updated range.
2. Set `requiredPlugins["@deepseek-ai/dsh-client-ui-sidechat"].minimumVersion` in
   [`support.json`](../packages/dsh-sidechat-enhancements/support.json) to the lowest
   official Side chat version this build supports.
3. Run `pnpm run gen:types:lock` after changing the pins so the coordinated upstream
   graph and `types.lock.json` refresh together. Then run `pnpm run typecheck` and
   `pnpm test`; resolve any resulting type or test-mock changes, then run
   `pnpm run build`.
4. The release workflow runs
   `packages/dsh-sidechat-enhancements/scripts/tag-release.mjs` automatically for a
   stable (`latest`) publish. It reads the package version and `support.json`'s
   `dsh.baseline`, then runs
   `npm dist-tag add @monozx/dsh-sidechat-enhancements@<version> dsh-<major>.<minor>`
   for that DSH line. You can run `pnpm run release:tag:sidechat -- --dry-run` from
   the repository root to preview the npm commands, or run it without `--dry-run` to
   repair the tags. If the same release is later validated on another DSH
   major/minor line accepted by `dsh.supportedRange`, add it with
   `pnpm run release:tag:sidechat -- --line <major.minor>`; repeat `--line` to tag
   several lines. The package-local `pnpm run release:tag` runs the same script. The
   unsupported-DSH warning checks each release's `support.json` directly rather than
   consulting these tags; keep the tags as release metadata for tooling and
   consumers that select a DSH line.

Do not hand-edit a DSH bundle's `engines.dsh` independently of `support.json`: it is
generated from `dsh.supportedRange` by `pnpm run gen:engines`, and
`pnpm run check:engines` fails when it drifts. DSH reads `engines.dsh` before
installing or offering an update, and skips a mismatching installed bundle when it
loads the profile. The plugin's own update selection reads `support.json` and runs for
any known DSH version that loads the bundle; its out-of-range warning is a fallback for
legacy releases or explicit DSH version exemptions that still load. Keeping the two
declarations equal gives these paths the same boundary. Inside that boundary,
compatibility is still decided by each feature's runtime probe.
[`support.json`](../packages/dsh-sidechat-enhancements/support.json) holds this
bundle's runtime policy:
`requiredPlugins["@deepseek-ai/dsh-client-ui-sidechat"].minimumVersion` is the policy
gate for the official Side chat package, detected at runtime rather than declared in
`dsh.client.inject`; `dsh.baseline` records the release the build was validated
against, and `dsh.supportedRange` controls the generated `engines.dsh`, compatible
release selection, the fallback version warning, and the DSH lines for which release
tags are appropriate.

## Localization

- `locale/<language>.json` is the single home for every language's copy:
  `meta.title` and `meta.description` supply Plugin Manager metadata, `messages`
  holds the main Client UI copy, and `notices` holds bundle notices and self-update
  feedback.
  The bundle ships `en`, `zh`, `ja`, `es`, `fr`, `de`, `ru`, and `pt`.
- `src/client/locales.ts` defines the `Dictionary` interface and maps the imported
  locale JSON to the `dictionaries` and `noticeDictionaries` exports; it contains no
  translation text.
  `dictionaries` registers `messages` with `ctx.locale.register(NS, locale, dictionary)`;
  every language has its own complete translation, with no English aliases.
- To change copy, edit every locale JSON; when adding a language, add one
  `locale/<language>.json` with `meta`, `messages`, and `notices`.
  Run `pnpm test` and `pnpm run typecheck`.
  `tests/locales.spec.ts` checks that every locale has the same non-empty key set,
  is not an alias, and that its JSON supplies Plugin Manager metadata plus both
  Client dictionaries.

## Tests

The Vitest suite covers the Host title listener, retry behavior, provider-structure
guard and fork-boundary filter; compat-gate registration and Client entry wiring;
single-flight official-plugin install/version/update logic (including failed update
steps); the DSH compatibility status, update panel, dismissal persistence and
self-update receipts; the notice center and notice sources; locale dictionaries and
Plugin Manager metadata; the closed-history plus trigger, popup rows, rename and
archive behavior; the session activity model, row/tab/add-control indicators,
visible-sidechat acknowledgement and legacy-reminder suppression; the shortcut
migration; and the tab-width override. Each active upstream ledger entry lists its
dedicated tests under `tests`.
Run `pnpm test` for the Vitest suite; the real-DSH scenarios under `tests/dsh/` run
through `pnpm run test:dsh-compat` as described above.
The browser Primitives module is aliased to a local stub in `vitest.config.ts`, so
the suite runs in Node.
`.github/workflows/ci.yml` runs `check:compat`, typecheck, the ledger/release/matrix
checks and `pnpm test`, then builds and verifies that committed `lib/` outputs match
the source. A separate `dsh-compat` job runs the real-DSH scenarios and uploads
their evidence.
