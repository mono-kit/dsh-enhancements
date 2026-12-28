# Architecture: product bundles outside, feature probes inside

## Boundary

DSH-facing units are **product plugin bundles**, not internal features.

- One DSH row, one Host entry and one Client entry serve every feature of
  “Side chat enhancements”.
- Features inside that bundle probe and degrade independently.
- A feature becomes its own bundle only when users need to install, enable or
  remove that product capability independently.
- The generic library holds only domain-independent mechanics. A product-specific
  flow is not generalized until a second real consumer exists.

## Packages

```
packages/dsh-sidechat-enhancements   one DSH plugin bundle: side-chat features
packages/dsh-enhancements-updater    runtime-probed install/update hub for installed plugins
packages/dsh-worktree-manager        cross-Session Git worktree inventory, leases, metadata and safe removal
packages/dsh-subagent-manager          extensions for native subagents: worktree-aware start, dispatch records, task binding and Subagents-row details
libs/dsh-compat                      DSH-shaped context wrapper, API/capability checks + build helper
libs/dsh-release                     DSH/npm version lookup, self-update and update receipts
libs/dsh-notices                     notice instances/order center, update-warning policy + generic UI
tools/*                              standalone CLI/tool packages
```

- `packages/` are the only published DSH bundles. `libs/` and `tools/` declare no
  `dsh.bundle`, `dsh.client` or `engines.dsh`.
- Enhancement bundles do not depend on the hub or on one another.
- The hub checks every installed profile plugin that DSH reports as registry-updatable.
  Its static whitelist (currently just `@monozx/dsh-sidechat-enhancements`) selects the
  repository-specific install and line-tag update policy; other installed plugins get
  DSH's generic compatible-release candidate. It never installs or updates without a
  click. Enable, disable and uninstall stay in DSH's Plugin Manager.
- Enhancement feature modules stay inside their bundle: `src/auto-title`,
  `src/client/install-guide`, `src/client/sidechat`, `src/client/notices` and
  `src/client/sidechat-shortcut-setting.ts` are implementation details, not packages.
- `dsh-worktree-manager` is a separate product bundle, not a feature of the
  side-chat bundle or the updater. Its Host service owns inventory, metadata,
  native `flock` occupancy leases and guarded removal; four agent tools and
  authenticated same-origin Web routes call that one service. Its Client half
  registers the Worktrees panel, sidebar icon and Session environment summary
  row. It does not depend on Side chat or the updater.
- `dsh-subagent-manager` is a separate product bundle that extends native
  continuable subagents. Its Host service owns SubagentRecords,
  `start_subagent` / `list_subagents` tools and an authenticated same-origin
  API; it calls DSH's `subagents.startActivation` and treats
  `dsh-worktree-manager` and Agent Teams as optional services. Its Client half
  adds extension details to native Subagents rows and adds additive sidebar and
  composer slots; it does not register a second child-session list. It does not
  depend on Side chat or the updater, and the worktree manager never depends on
  it.

## Runtime compatibility

Version-gated DSH bundles here declare `engines.dsh`. The side-chat bundle and the
updater do not import DSH packages at runtime and therefore omit `@deepseek-ai/dsh*`
peer dependency ranges; the worktree manager imports `@deepseek-ai/cordis` and
`@deepseek-ai/dsh-tools` at runtime and declares those peers (and dev dependencies)
so the profile resolves the running DSH installation's copies. `engines.dsh` is
generated from the same bundle's `support.json`
`dsh.supportedRange` by `pnpm run gen:engines`; `pnpm run check:engines`, CI, release
checks and the publish script refuse a stale value. DSH evaluates this manifest field
before installing or offering an update, and the profile loader skips a bundle whose
`engines.dsh` rejects the running DSH. This is the install-time and load-time
compatibility boundary. Once DSH moves beyond that boundary, the bundle's own code
cannot show a warning; recovery is DSH's Plugins page, which can replace an installed
registry bundle with a release whose `engines.dsh` accepts the new runtime.

The `dsh-enhancements-updater` hub is the deliberate survivor. Its `support.json` sets
`dsh.runtimeProbed: true`; `gen:engines` then ensures its manifest carries no
`engines.dsh`, so DSH does not skip it merely because the running version moved past a
declared range. Instead its client entry uses a small common subset of the Plugin
Manager Remote and `shell.overlay`, and renders nothing when those capabilities are
absent. That keeps it available to offer first installs for whitelisted bundles and
updates for installed plugins that are themselves skipped. It is still not a universal
guarantee: DSH's native Plugins page
remains the final recovery path when the hub cannot run or cannot find a compatible
release.

The side-chat bundle's 0.4.x line is built against DSH 0.4.0-rc.1 API shapes. Within
its boundary, each feature's compatibility is decided at startup by its own capability
probe rather than by comparing release numbers, so a missing optional service or
changed private structure skips only that feature. Runtime degradation does not widen
the install boundary: a release that needs a newer DSH must raise
`dsh.supportedRange` and regenerate `engines.dsh`.

The side-chat bundle also publishes an npm dist-tag `dsh-<major>.<minor>` for each
DSH release line it supports. When the bundle loads, `@monozx/dsh-release` looks for a
newer compatible release at startup for any known running DSH version, and on demand
from the bundle's Plugins page: it reads the npm package metadata and each
candidate's own `support.json`, then returns the newest release newer than the
installed one whose `dsh.supportedRange` accepts the running DSH version. DSH's Plugin
Manager confirms that the installation is registry-updatable and performs the chosen
update; local `file:`/`link:` and Git installs get no inline action. A supported
install shows a neutral update notice; an out-of-range warning survives only as a
fallback for installs that still load, such as legacy releases without `engines.dsh`
or an explicit DSH version exemption. Dist-tags remain release metadata and are not
consulted by DSH when it selects an update. Because `engines.dsh` gates installs, an
old DSH skips newer incompatible releases; a fresh install of a package name whose
`latest` is outside the range must instead name a compatible older release (for
example through its DSH tag).

The merged bundle's root Host and Client `apply` functions require no optional
service themselves; they delegate to `runCompat` with the generated definitions from
`src/compat.manifest.ts`. Each feature is mounted in its own Cordis child scope after
its declared required services and capabilities pass:

- **Automatic titles (Host)** inject `sessionTitle`, verify its methods and the
  provider-registration shape, then mount. A changed structure logs a skip and
  registers no listener; another feature is not affected.
- **Official Side chat installer (Client)** injects `remote`, `slots`, `locale`
  and `sidebarRightTabs`, verifies the methods it uses, then registers its panel,
  toast and guide. If the whole service group is missing, that feature stays
  dormant; if a present API is wrong, its probe logs the skip.
- **Closed-history plus menu (Client)** injects `remote`, `remote:session`, `slots`,
  `locale`, `sidebarRight`, `sessions`, `workspaces` and `contextMenus`, and requires
  `sidebarRight.openResourceIn` and `openTabIn`. It registers the add-tab menu and
  the Start-page fallback control only while those contracts hold.
- **Session activity indicators (Client)** injects `slots`, `locale`, `sidebarRight`,
  `sessions`, `workspaces`, `uiSession` and `uiSession:sessionStatus`, and requires
  the `sidebarRight.mounted` and `uiSession:sessionStatus` snapshot/subscription methods. `mark`, `readingReady`
  and `sidebarRight.isExpanded`/`active` are optional capability contracts.
- **Shortcut migration (Client)** injects `shortcuts` and `locale` and verifies
  the catalog/config snapshot methods plus `edit`/`describeBinding`. It waits
  once per page load for the official command, makes at most one automatic
  edit, then stops observing; it runs even when the installation guide is
  skipped. When mounted, it publishes the settings section to the existing
  bundle settings page, so the section also works on plugin managers without
  the newer additive bundle-settings slot. Notice actions and the edit/undo
  controls use the same public shortcut preference API.
- **Notices (Client)** injects `slots` and `locale`; it registers the localized copy,
  the single notice overlay host and the shared update/compat notice policy.
- **Right-sidebar tab styling** is a static CSS module. When the DOM anchors are
  absent its selectors are inert; it has no runtime service contract.

`@monozx/dsh-compat` supplies `evaluateCapabilities`, `methodsCheck`,
`formatCapabilityFailures`, `guardSync`/`guardAsync` and the feature capability
checks alongside the Context wrapper and status store. It imports no DSH runtime
modules so it can be bundled into Host and Client artifacts. `@monozx/dsh-notices`
owns notice centers/managers, dismissal-aware release-warning policy and reusable
React overlay/update-panel components; `@monozx/dsh-release` owns DSH/npm release
versions, self-update orchestration and HMR receipts. It knows nothing about Side chat, Session titles,
plugin names or versions. Product flows such as the official Side chat installer remain private
to their plugin bundle. Only when a second real consumer needs the same installer
behavior should a generic component be extracted, parameterized by caller-owned
package name, version source/requirements, health checks, install/activate
actions and localized status copy.

`@monozx/dsh-notices` supplies per-plugin `NoticeCenter` instances, a multi-source
manager for stable ordering across registered centers, dismissal storage and the
generic release/compatibility update-notice policy. Its root entry remains
render-free and has no module-level singleton across bundles. The separate `./ui`
entry provides the reusable React notice host and compatibility/update panel and
injects its own styles when loaded. A plugin or shell owns its manager/center
instances and projects its own sources and localized copy into them.

## Build-time wrapping

`@monozx/dsh-compat` is a plain npm library, not a DSH plugin. The shared build
helper `wrappedEntry()` generates a build-only entry for each plugin half; the
generated entry imports and re-exports the plugin's original module, then wraps
the named `apply(ctx, config)` so the plugin receives a transparent,
DSH-shaped Context wrapper. `inject`, `Config`, other named exports, async apply
and returned disposers stay intact. There is no per-plugin wrapper
configuration: every DSH plugin built by the unified preset is wrapped.

`wrapDshContext` keeps the standard DSH API shape. `ctx.sessionTitle`,
`ctx.slots`, `ctx.locale`, `ctx.shortcuts`, `ctx.sidebarRightTabs` and
`ctx.get()` for associated Remote namespaces still mean what they mean to DSH.
The wrapper accepts both the DSH 0.3.x dot spelling (`remote.session`) and the
DSH 0.4.0 colon spelling (`remote:session`). Before a
`ctx.inject(deps, callback)` callback runs, the wrapper checks the adapted
services' live method shapes and skips only that callback with a log line when a
contract is broken; callback contexts are wrapped too. `ctx.get()` returns
`undefined` for an adapted Remote namespace missing required methods, so
optional features degrade as if it were absent. The checks compare live runtime
objects, never DSH version numbers. It never translates one API shape into
another: an unrecognised shape is incompatible.

Each plugin keeps one hand-written `src/compat.manifest.ts` manifest declaring both
runtime halves (`host`/`client`) with each feature's `policy` and `requires`.
`scripts/generate-compat.mjs` scans exported functions carrying a
`@compat-feature <id>` JSDoc marker and emits target-specific
`src/compat.host.ts` / `src/client/compat.client.ts` files that import only
that half's feature modules and bind each `mount`. Entries import only their
generated half and call `runCompat(ctx, compat)`. The generator rejects missing,
duplicate or mismatched markers and `--check` detects stale outputs; package
tests compare marker ids and generated feature keys.
Only declared `requires` and `capabilities` are checked/managed: undeclared or unknown API usage
passes through with the original DSH behavior (features stay responsible for it)
rather than being fail-closed. Business feature functions remain standard DSH code
and never import the compat layer. The gate mounts each feature in its own
Cordis child Fiber, retains the Fiber for cleanup, preflights the live contract
of `requires`, runs an optional fallback when the primary contract is
unavailable, invokes the per-feature hooks, and disposes that Fiber on failure.
An optional feature that cannot be satisfied is skipped; an unavailable `core`
feature blocks the whole plugin before any business feature mounts.

`requires` is also the Cordis injection list, so it only contains service names.
A feature narrows its contract with `capabilities.required`, a map from a
service-relative path to the methods it calls (for example
`'uiSession:sessionStatus': ['getSnapshot', 'subscribe']` or
`'sidebarRight.mounted': ['getSnapshot', 'subscribe']`). Missing paths or
methods fail that feature with the exact path in the reason. `capabilities.optional`
records methods the feature can live without: absence is allowed, but a present
non-function is rejected before mount. This keeps service-level checks to shared
baselines instead of making every feature accept a union of methods from past
and future DSH versions. The manifest generator copies these literal contracts
into the generated compat wiring.

API usage is additionally scanned with the TypeScript AST by
`scripts/check-api-usage.mjs` (`pnpm run check:api`), which compares literal
`ctx.get(...)` / `ctx.get.bind(ctx)(...)`, `ctx.inject([...])`, `requires: [...]`
and `ctx.<service>` accesses with the checker table. It reports unknown names so
they can be reviewed or given a checker; the runtime still passes undeclared
names through with original DSH behavior. The scan is advisory about dynamic
or aliased calls that it cannot resolve.

Checks verify the API surface a feature actually uses. Shape-preserving semantic
changes cannot be detected by a probe; the upstream gap ledger remains the
maintenance signal for those, together with tests against real DSH releases.
The [testing strategy](testing.md) maps these boundaries to package-owned
capability suites, shared-library contracts and ledger-linked tests.

## Minimal install/update hub

`@monozx/dsh-enhancements-updater` reads
`remote:pluginManager.listBundles({})` and considers every installed profile plugin
that DSH marks `update: 'registry'` and that is not the hub itself. Its preconfigured
whitelist selects the repository-specific policy, not the inspection scope. A missing
whitelisted entry gets an Install action using a `dsh-<major>.<minor>` npm dist-tag
resolved from the running DSH version through DSH's `inspect`. An installed whitelisted
bundle gets an Update action only when that line tag names a version that DSH's
`listVersions` also reports as a newer usable release.

Every other installed registry plugin is checked through DSH's generic
`listVersions` decision: the newest stable, non-deprecated, compatible bundle release.
Those generic rows use the package name as their title and call the same
`updateBundle`. Uninstalled non-whitelisted plugins are not known to the hub and stay
with DSH's native Plugins page; file, link and Git installations without
`update: 'registry'` are skipped. Clicks call `installBundle` or `updateBundle`;
nothing changes without a click, and enable, disable and uninstall are not exposed
here.

The overlay is one `shell.overlay` entry built with plain React and inline styles. It
shows the aggregated actionable install and update rows, keeps a dismissal for the
same DSH version and action set, and renders nothing when the Remote or overlay slot
is unavailable. There is no full management page to keep in sync with the Plugins
page.

## Workspace

`pnpm-workspace.yaml` includes `packages/*`, `libs/*` and `tools/*`, and holds a
`catalog:` of shared dev-tool versions (TypeScript, tsdown, Vitest and related
 testing/build dependencies). Each plugin package declares the tools it uses with
`catalog:` references; dependencies that follow a plugin's own DSH line stay
local to that plugin.

Each DSH plugin keeps its own `types.config.json` as the per-package type source
and upstream pin. The shared TypeScript CLI `tools/dsh-typegen` (`@monozx/dsh-typegen`)
reads it via `--package <dir>`; the package's `src/` holds TS sources and the
separately built `lib/` holds the executable CLI. Moving the generator does not
merge the pins: different plugins can follow different DSH versions. CI checks
that built `lib` outputs stay current. Every package with generated types also
commits a `types.lock.json`; normal generation installs that complete graph with
`npm ci`, so optional peers and transitive dependencies cannot float with new
upstream prereleases. `--update-lock` is the only path that resolves a fresh graph
and is followed by committing the lockfile together with the explicit pin change.

The upstream ledger is package-owned data: any workspace package may keep
`<package>/upstream-ledger/*.yaml` beside its code. `code` paths are relative to
that package, and `verified` is checked against the same package's pins
(`types.config.json`, or an optional flat `upstream-pins.json` for packages
without generated types). The repository root keeps only the shared template,
documentation and scripts; `scripts/check-upstream-ledger.mjs`,
`upstream-status.mjs` and `upstream-diff.mjs` discover every package-owned
ledger, so status and review still aggregate across the workspace. Internal
feature directories do not get their own ledger roots.
