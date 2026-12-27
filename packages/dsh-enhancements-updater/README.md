# @monozx/dsh-enhancements-updater

A minimal, cross-version install and update hub for installed DSH plugins. It
reads DSH's bundle inventory and checks every installed profile plugin that DSH
reports as registry-updatable; there is no full management page.

## Policy by plugin

- **Whitelisted and not installed:** offers Install using that package's
  `dsh-<major>.<minor>` npm dist-tag for the running DSH version. The tag is
  resolved through DSH's `inspect` and the exact version is installed.
- **Whitelisted and installed:** asks DSH for newer versions and offers Update
  only when the version named by that package's `dsh-<major>.<minor>` tag is also
  a newer stable, non-deprecated, DSH-compatible bundle. The line tag avoids
  trusting historical releases whose manifest predates generated `engines.dsh`.
- **Not whitelisted and installed:** uses DSH's generic `listVersions` decision,
  offering the newest stable, non-deprecated, compatible bundle release. The row
  uses the package name as its title.
- **Not installed and not whitelisted, or installed without `update: 'registry'`:**
  left untouched; DSH's native Plugins page handles installs and local/Git installs.

Nothing is installed or updated without a click. Enable, disable, uninstall and
other plugin management stay in DSH's native Plugins page.

The actions appear in one small `shell.overlay` card built with plain React and
inline styles. Dismissal is remembered for the same DSH version and actionable
set; a newly available update or install brings the card back. When the overlay
slot or Plugin Manager methods are unavailable, the hub renders nothing.

## Cross-version policy

The hub deliberately omits `engines.dsh`: its `support.json` sets
`dsh.runtimeProbed: true`, and the workspace engine generator removes any
`engines.dsh` field from its manifest. This is what lets it remain available to
offer updates when an installed plugin was skipped after a version change. It uses
only a narrow common subset of `shell.overlay`, `remote:pluginManager`,
`listBundles`, `inspect`, `listVersions`, `installBundle` and `updateBundle`, and
falls back to rendering nothing if those are missing. If the hub itself cannot run,
DSH's native Plugins page remains the final recovery path.

The whitelist lives in `src/client/hub.ts` (`MANAGED_PLUGINS`) and selects this
repository's install/line-tag policy, not the scan scope. Adding a sub-repository
plugin means adding its package name, title key and line-based install spec there
and publishing a new hub release. Other installed registry plugins already get
generic DSH updates without being added to the whitelist.
