# @monozx/dsh-enhancements-updater

A minimal, cross-version install and update hub for this repository's whitelisted
DSH bundles. The current whitelist contains only
`@monozx/dsh-sidechat-enhancements`.

The hub does not scan every installed plugin and has no full management page. It
reads DSH's Plugin Manager Remote and acts only on the packages in its
preconfigured whitelist:

- **Not installed:** offers Install using that package's
  `dsh-<major>.<minor>` npm dist-tag for the running DSH version.
- **Installed and updatable:** asks DSH for newer versions and offers Update to the
  newest stable, non-deprecated release whose `engines.dsh` accepts the running
  DSH.
- **Installed and current, or not whitelisted:** does nothing.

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
find and update a sub-plugin that DSH skipped after a version change. It uses only
a narrow common subset of `shell.overlay`, `remote:pluginManager`, `listBundles`,
`listVersions`, `installBundle` and `updateBundle`, and falls back to rendering
nothing if those are missing. If the hub itself cannot run, DSH's native Plugins
page remains the final recovery path.

The whitelist lives in `src/client/hub.ts` (`MANAGED_PLUGINS`). Adding a
sub-repository plugin means adding its package name, title key and line-based
install spec there and publishing a new hub release. There is no runtime
discovery of arbitrary installed plugins.
