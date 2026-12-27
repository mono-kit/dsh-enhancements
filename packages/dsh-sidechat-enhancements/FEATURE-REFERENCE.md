# Side chat enhancements: detailed feature reference

**English** · [中文](FEATURE-REFERENCE.zh.md)

This reference keeps the detailed behavior and compatibility notes. For the feature-first overview with real-DSH demos, see [README.md](README.md).

**Automatic titles for DSH side chats, a guided setup for the official plugin, and a few sidebar refinements.**

Side chat enhancements is a companion bundle for the official experimental **Side chat** plugin (`@deepseek-ai/dsh-client-ui-sidechat`).
The official plugin continues to own side chats: the Start-page and text-selection entries, the shortcut and `/side` command, forks, right-sidebar tabs, and the conversation list remain its responsibility.

- **[Automatic title after the first message](#automatic-title-after-the-first-message)** — the registered title provider can name a side chat after its first text message.
- **[Official plugin installation and version panel](#official-plugin-installation-and-version-panel)** — a one-time notice, a state-specific guide, and a version panel for the plugin this bundle depends on.
- **[DSH compatibility and updates](#dsh-compatibility-and-updates)** — shows the running DSH version, declared support and unavailable features, and offers the newest compatible npm release with an inline update.
- **[Shortcut and tab-width refinements](#shortcut-and-tab-width-refinements)** — wider tab chips and a macOS Web shortcut not intercepted by Chrome.
- **[Closed side-chat menu on the add-tab button](#closed-side-chat-menu-on-the-add-tab-button)** — the right-sidebar plus opens closed, unarchived side conversations in place with reopen, inline rename and archive.
- **[Session activity: running, unread and waiting](#session-activity-running-unread-and-waiting)** — side-chat activity rolls up onto the main Session row, side-chat tabs and the right-sidebar add control.

This is an enhancement layer, not a fork. The official plugin must be installed and enabled in the same DSH profile.

This bundle's 0.3.x line is built against DSH 0.3.0-rc.2. Its `engines.dsh` is generated from `support.json`'s `dsh.supportedRange`, so DSH refuses or skips releases outside that range. Within the range, each internal feature mounts independently and checks the DSH APIs it uses at startup, so an unavailable service, method or private structure skips only that feature. Missing right-sidebar tab anchors simply make the width stylesheet inert.

## Install

Install the bundle into a DSH profile. To install the published package from npm:

```sh
dsh plugin --profile web add @monozx/dsh-sidechat-enhancements
```

From a local checkout, run the following at the package root (the directory containing `package.json`):

```sh
dsh plugin --profile web add .
```

The same options are available in the Web app under **Plugins → Add plugin**, which accepts a package name or a local path.
Here `web` is the Web profile name; replace it when using another profile.

Installing this bundle does not install the official **Side chat** plugin.
After a reload, the bundle checks for the plugin and displays a state-specific installation guide when it is missing, disabled, or out of date.
The official plugin can also be installed or enabled directly from **Plugins**.
Confirm that both **Side chat enhancements** and **Side chat** are enabled.

## Features

The screenshots below use a fresh DSH profile, the English interface, and sample data.

DSH 0.3.0-rc.2's official Side chat lists unarchived used side conversations in the source conversation's Session panel. The bundle keeps a faster in-place path: clicking the right-sidebar **+** opens the same closed, unarchived side conversations in an anchored popup and supports reopen, inline rename and archive without leaving the current sidebar context.

### Automatic title after the first message

Side chats begin with a localized default title such as `Side conversation (1)`.
That title has a user source, so it is pinned and the standard title provider cannot rename it.
After the first user message containing text, the Host waits for that turn's `request/header` to be logged, then requests `sessionTitle` to refresh once; the title call therefore uses the side chat's own current model route rather than the route inherited from earlier history.
It stops observing that session after success.
If the provider call fails, the `request/header` for the next textual user message triggers another attempt, for at most three attempts in total (the initial attempt plus two retries).

A side chat forked from a main conversation inherits the main conversation's messages in its seed log.
During the refresh, the bundle reads only messages from `session.inheritedEventCount` onward, so the title is based on the side chat's own first message and not on the inherited history.
With an all-prompts provider, the generated title is pinned after it succeeds, so later messages cannot reintroduce that history.
This filtered refresh only runs when the bundle can confirm that a provider is registered in `SessionTitleService`.
If the provider registration structure this bundle relies on is missing or unrecognized, it logs a warning and skips automatic title generation instead of falling back to an unfiltered provider refresh.
When it confirms there is no registered provider, it does not call the public `sessionTitle.refresh()` fallback path: that fallback derives its title from the first user message in the whole log, which for a seeded side chat comes from the inherited main conversation.
The bundle instead keeps the official default title and checks again after a later textual user message and its `request/header`.
`dsh-base` includes a first-prompt title provider by default, so a composition without any provider is uncommon.

The matcher recognizes the official plugin's default labels in every language, their numbered forms, and the legacy `Side chat` / `Side chat N` labels.
Titles written by a provider or fallback, and titles the user edited to other text, are left unchanged.
The title snapshot has no separate "official default" marker, though, so a title the user manually edits to wording exactly matching an official default is still treated as a default title.

![DSH window with the Watering plan side-chat tab selected after its first message](docs/screenshots/sidechat-auto-title.png)

*After the first message, the selected side-chat tab is titled `Watering plan`. The inherited history above it is never visible to the title provider.*

For the sequence, state machine and DSH constraints behind this Host feature, see [the automatic-title architecture note](docs/auto-title-architecture.md).

### Official plugin installation and version panel

The bundle's page in **Plugins** includes an **Official Side chat plugin** panel.
It displays the catalog target version, the minimum supported version, the installed version, and the current status, and presents the applicable action: install the catalog target, enable, update a version below the minimum, or reactivate.
**Check again** reports success or failure.
The panel reads the official package through `pluginManager.listBundles()`, refreshes on `plugin-manager/changed` and after `connection/reset`, and does not poll.

Statuses include not installed, installed version below the minimum, installed but disabled, enabled and waiting for activation, running, and catalog target below the minimum.
An installed version at or above the minimum is supported even when it differs from the catalog target; a newer version is never downgraded to match the catalog.
When action is required, a one-time notice appears at the top of the page once per browser session for each kind of issue, with text and an action appropriate to the current state; clicking it opens the installation guide.
The guide can be reopened at any time from the Plugins panel and, while action is required, is also available from the **Side chat setup guide** card on the right-sidebar Start page.
If automatic installation is unavailable, the guide provides a link to the official plugin in **Plugins** and manual steps.
Installation progress and failures are reported through the bundle's unified notice overlay.

![A one-time notice that the official Side chat plugin is required](docs/screenshots/sidechat-install-prompt.png)

*The one-time notice displayed when the official plugin is not installed.*

![The installation guide showing the current state and install action](docs/screenshots/sidechat-install-guide.png)

*The installation guide opened from **Open installation guide**, showing the current state and applicable action.*

### DSH compatibility and updates

This bundle's page also includes a **DSH compatibility and updates** section. It shows the running DSH version, the declared support range and validated baseline, the startup compatibility result with any unavailable features, and the newest npm release whose `support.json` accepts the running DSH version. **Check for updates** runs the same release lookup as the startup update notice, and a matching release offers an inline update action through the Plugin Manager with progress, restart-required and failure feedback.

### Shortcut and tab-width refinements

#### macOS Web shortcut

Chrome intercepts the official default `Option+Command+S` before the page receives the key event.
On DSH Web for macOS, the bundle therefore calls DSH's public `shortcuts.edit` API at runtime to change the `sidechat.new` binding to `Command+Shift+;`.
DSH Web does not accept the single-modifier `Command+;`, which is why Shift is included.
The change is written to DSH's shortcut preferences, and the settings page and the **Side conversation** card on the Start page both display the new key combination.
The bundle checks only once while a page loads, waiting only for the shortcut catalog to become available, and makes at most one automatic edit. It does not observe or rewrite later shortcut changes in that page. The adaptation runs only while the command retains its unmodified default binding and the new combination is available; shortcuts chosen, removed, or overridden by the user are unaffected.

After an adaptation is actually saved, a one-time non-blocking notice explains that the official combination is intercepted and offers **Edit shortcut** and **Undo adaptation**. Edit opens this bundle's settings page with the recorder ready; undo turns automatic adaptation off first, then restores the official shortcut default. The bundle settings page provides the **Adapt the side-chat shortcut automatically** switch, the current effective key, and controls to edit, remove, or restore the official shortcut. The switch is stored in the current browser and applies to the next page load; turning it off stops future automatic adjustments without reverting an already changed key. Save failures and occupied target keys produce an actionable failure notice.

#### Tab width

The minimum width of a right-sidebar tab is `136px`, which accommodates the side-chat title and a two-digit number alongside the icon and close button.

### Closed side-chat menu on the add-tab button

DSH 0.3.0-rc.2 has no `sidebar.right.tab.add.actions` slot or `renderAddTab` hook, and its right-sidebar **+** opens the Start guide directly. This enhancement keeps the add-button quick switcher: when the current source conversation has closed, unarchived side conversations, it opens an anchored menu of those conversations instead of the guide. Each row reopens the side conversation in the current Session; the row actions rename inline or archive through the official Side chat action. Already-open, archived or missing children are omitted, and rows are ordered newest first with the same warning/ongoing/idle status glyphs as the session rows. A localized **Start** action stays pinned at the bottom of the menu and opens the shipped Start guide in the captured pane; it is omitted when that pane already has a Start tab, while the add control itself remains visible whenever there are closed sidechats to list. When that pane already has Start and exactly one closed sidechat remains, a plain click on the add control reopens that sidechat immediately instead of showing a one-row menu; Shift+click or right-click still opens the management menu for rename and archive.

When there are no closed side conversations the click is not consumed and the shipped Start guide still opens normally. The menu is rendered through `shell.overlay` and uses the public `sessions`, `workspaces`, `sidebarRight` and `remote.session` service shapes; it does not rely on an add-tab slot.

### Session activity: running, unread and waiting

The indicators read the official Session status service (`uiSession.sessionStatus` in DSH 0.3, `uiSession:sessionStatus` in 0.4); the activity entry waits for either spelling and starts one shared scope. There is no separate unread database:

- **Left Session sidebar** — each row paints one leading dot for the combined activity of the Session and its unarchived side chats. Loading is the highest priority and replaces either unread dot; below it, a failed unread reply is red and an unread reply is green. A row never shows a loading indicator and an unread dot at the same time. A pending interaction (from the Session itself or a side chat) is not a yellow dot on the left: the row shows a compact Codex-style hint immediately to the right of its title (`Awaiting approval`, `Plan review`, or `Waiting for answer`) instead. A session waiting on the user does not contribute a loading dot, even when DSH 0.3 keeps its `running` flag true. When the official row paints its own primary dot and that dot differs from the combined state, the bundle replaces it in place in the leading seat; there is no second trailing dot. Archived side chats are excluded.
- **Side-chat tab** — this bundle shadows the official keyed `sidebar.right.pane.tab.title` entry at a lower priority for both the package-id key (`@deepseek-ai/dsh-client-ui-sidechat`, used by 0.3.0-rc.3 and newer) and the older `sidechat` key. It keeps the official warning and running marks and adds a green dot for an unread successful reply and a red dot for an unread failure.
- **Right-sidebar add control** — each source Session's add button aggregates its closed, unarchived side chats: waiting is amber, running is a spinner, unread success is green, and unread failure is red. The state is written to `data-sidechat-activity` and to the button's `aria-description`. Because 0.3.0-rc.2 has no public badge slot for this control, this is the one surface that targets the rc.2 `[data-dockkit-add-tab]` element.
- **What counts as read** — a side chat is acknowledged only when its tab belongs to the Session on screen, is selected in a visible right-sidebar pane, and the page is visible and focused. The bundle then calls rc.2's `uiSession.sessionStatus.mark(sessionId, false)`; a failed acknowledgement is retried with backoff while the tab stays visible. A tab being viewed never flashes green; a completion that arrives while the user is elsewhere keeps the official `completionUnread` record, so tabs, the sidebar roll-up and the add control all share one Host-confirmed reading state.
- **Legacy reminders** — official DSH never acknowledges a side-chat completion for reading a right-sidebar tab. When this bundle starts, it therefore treats existing side-chat `completionUnread` records as already-seen legacy reminders and suppresses them until they clear or that side chat starts a new turn. The baseline waits until both the reading baseline and the Session list are ready, and identifies side chats from their `origin: 'side'` metadata as well as closed-history projections so an async projection load cannot make an old reminder reappear. Completions observed after that baseline, and any completion after a new turn, show normally. This prevents previously closed, already-read side chats from suddenly raising green dots.

The right-sidebar side-chat tabs and add control keep the official warning color and use amber only there; the left sidebar replaces its yellow pending dot with the title hint described above.

See [DSH 0.3 activity verification captures](docs/screenshots/activity-dsh-0.3/README.md) for the recorded states (pending, running, unread, after reload) and a short GIF from a real DSH 0.3.0-rc.3 run.

## Requirements and compatibility

- The official `@deepseek-ai/dsh-client-ui-sidechat` plugin must be installed and enabled in the same profile. This bundle does not declare it as a DSH injection dependency; it detects the official plugin at runtime and stays loaded with the setup guide when the plugin is absent.
- This bundle's 0.3.x line is built against DSH 0.3.0-rc.2 and declares `engines.dsh`, generated from its `support.json` `dsh.supportedRange`, so DSH installs or offers it only on supported releases. Within that range, each internal feature is mounted in its own scope after probing the services and APIs it needs; a missing or changed contract skips only that feature. The installation guide and status panel accept any official Side chat version at or above the minimum declared in [`support.json`](support.json), rather than requiring the catalog target exactly.
- When an internal feature is waiting for a missing service, has an unsupported contract or runs through a fallback, the bundle shows a dismissible notice once startup has settled. Unavailable features and their reasons also appear in the **DSH compatibility and updates** section of the bundle's Plugins page.
- DSH refuses releases whose generated `engines.dsh` rejects the running DSH and skips a mismatching installed bundle when loading the profile; updating from DSH's Plugins page to a compatible release is the recovery path. When the bundle does load on any known DSH version, it checks after startup settles for the newest non-deprecated release newer than the installed version whose own `support.json` accepts the running DSH version. A supported DSH shows that update as a dismissible notice with an inline action; DSH's Plugin Manager performs it when the installation is registry-updatable. Local `file:`, `link:` and Git installs get no inline action.
- A legacy build without `engines.dsh` or an explicitly exempted install can still load outside `dsh.supportedRange` in [`support.json`](support.json). It shows a dismissible advisory warning after startup settles, naming the running DSH version, declared support and validated baseline, and folds feature details into that warning instead of stacking another notice. Dismissal is remembered per DSH release and bundle version in browser local storage, and the warning returns when either version changes. The background compatible-update lookup can still surface an inline update after dismissal.
- In DSH 0.3.0-rc.2 the official Side chat lists unarchived used side conversations in the source conversation's Session panel. This bundle adds the in-place right-sidebar plus menu described above without removing that official entry.

The bundle ships `en`, `zh`, `ja`, `es`, `fr`, `de`, `ru`, and `pt` interface copy.

## License

MIT © mono-kit contributors. See [LICENSE](LICENSE).
