# Side chat enhancements

**English** · [中文](README.zh.md)

**Make DSH side chats feel finished: they name themselves, surface what needs attention, and keep setup and updates close at hand.**

Side chat enhancements is a companion bundle for the official experimental **Side chat** plugin. The official plugin still owns creating side chats, forks, `/side`, tabs, and the conversation list. This bundle adds the experience layer around them.

## What you get

| Capability | What changes |
| --- | --- |
| **Automatic titles** | A new side chat gets a meaningful title from its first text message instead of staying on `Side conversation (1)`. |
| **Closed-sidechat menu** | The right-sidebar **+** lists closed side chats. Reopen one, rename it inline, or archive it without leaving the current sidebar. |
| **Activity at a glance** | Running, unread, and waiting states surface on the Session row, side-chat tabs, and the right-sidebar **+** button. |
| **Guided official-plugin setup** | When the official Side chat plugin is missing, disabled, or below the minimum version, a notice and state-aware guide show the exact next step. |
| **Compatibility and updates** | DSH refuses or skips releases whose generated `engines.dsh` does not accept the running version; inside the supported range each feature degrades independently, and a newer compatible release is offered as an inline update. |
| **Everyday polish** | A macOS Web shortcut that Chrome does not swallow, wider right-sidebar tabs, and eight interface languages. |

> **Gated by DSH, resilient inside the range.** DSH reads the `engines.dsh` generated from this bundle's `support.json` and refuses or skips releases that do not accept the running DSH version. After a DSH upgrade moves beyond the range, the profile skips this bundle, so DSH's Plugins page is the recovery path for installing a compatible release. Within the range, each feature probes the APIs it needs, so a changed API or missing service disables only that feature, and a newer compatible plugin release is offered as an inline update through DSH's Plugin Manager. A legacy or explicitly exempted build that still loads out of range keeps the advisory warning and compatible-update check.

The official **Side chat** plugin must be installed and enabled in the same DSH profile. This bundle detects it and stays available with setup guidance when it is missing.

## Install

In DSH Web, open **Plugins → Add plugin** and enter `@monozx/dsh-sidechat-enhancements`, or run:

```sh
dsh plugin --profile web add @monozx/dsh-sidechat-enhancements
```

From a local checkout, run this at the package root (the directory containing `package.json`):

```sh
dsh plugin --profile web add .
```

Reload DSH, then confirm that both **Side chat enhancements** and **Side chat** are enabled. `web` is the Web profile name; replace it if you use another profile.

## See it in action

All captures below come from real DSH Web sessions with the English interface and the local deterministic test model.

### Activity you can read at a glance

Side-chat activity rolls up onto the main Session row and the right-sidebar controls. Running replaces unread instead of showing both; waiting for your answer appears next to the Session title as a concise hint; a reply that finishes while you are away keeps a clear unread marker. Previously read reminders stay quiet after a reload.

![Activity states on the Session list, side-chat tabs, and right-sidebar add button](docs/screenshots/activity-dsh-0.3/dsh-0.3-activity.gif)

*Running, unread, and waiting states from a real DSH 0.3 Web session.*

### Titles that name themselves

A new side chat starts with a localized default title. After its first text message, the bundle asks DSH's title provider to name it from that message using the side chat's own model route. A title you chose yourself is left untouched.

![A side chat changing from the default Side conversation title to a generated title](docs/screenshots/sidechat-auto-title.gif)

*The default title is replaced after the first message.*

### Closed side chats, one click away

The right-sidebar **+** opens a menu of closed, unarchived side chats for the current Session. Select a row to reopen it in place, use its inline actions to rename or archive it, or choose **Start** to open the official Start guide. When there are no closed side chats, the add button behaves as usual.

![The right-sidebar add menu listing a closed side chat and then reopening it](docs/screenshots/sidechat-closed-history.gif)

*Closing a tab does not lose the side chat: it stays available from the add menu.*

### Guided setup for the official plugin

The bundle's Plugins page shows the official Side chat plugin's catalog target, minimum version, installed version, and current status. It offers the action that fits the state: install, enable, update, or reactivate. The guide can be reopened at any time, and setup progress or failure feedback appears in the same notice area.

![The installation guide for the official Side chat plugin showing the current state and action](docs/screenshots/sidechat-install-guide.png)

*The installation guide makes the current state and the next action explicit.*

### Compatibility and updates without guesswork

The Plugins page shows the running DSH version, declared support range, validated baseline, startup compatibility result, and any unavailable features. DSH enforces the generated `engines.dsh` when it installs a release, offers an update, or loads the profile:

- **Incompatible releases are gated before plugin code runs.** DSH refuses a release that does not accept the running version, and skips an installed bundle after a DSH upgrade moves beyond its range. When a compatible release exists, update this bundle from DSH's Plugins page.
- **Features degrade inside the supported range.** Each feature checks its required DSH APIs independently; a missing service or changed API disables only the affected feature.
- **Compatible updates are detected for you.** When this bundle loads, it checks for the newest non-deprecated release newer than the installed version whose own `support.json` accepts the running DSH version. For a supported runtime this appears as a dismissible update notice with an inline action; the same lookup runs from the compatibility and updates panel. When the install is registry-updatable, DSH's Plugin Manager performs the update. Local `file:`, `link:`, and Git installs get no inline action.
- **The out-of-range warning is a fallback.** A legacy build without `engines.dsh` or an explicitly version-exempted install can still load outside the declared range. It shows a dismissible warning naming the running DSH version, declared support, and validated baseline; dismissal is remembered for that DSH and bundle version pair. The background check can still surface a compatible release after dismissal. Local `file:`, `link:`, and Git installs remain warning-only for updates.

![The out-of-range warning showing the running DSH version, declared support, explanation, and dismiss action](docs/screenshots/sidechat-out-of-range-warning.png)

*On a legacy or exempted install that still loads outside the declared range, the warning explains the mismatch and stays dismissible.*

![The DSH compatibility and updates panel showing running DSH, declared support, compatibility status, and update check](docs/screenshots/sidechat-compatibility-panel.png)

*The compatibility panel puts the running build, declared support policy, and update check in one place.*

### More polish for daily use

- **macOS Web shortcut** — Chrome intercepts the official `Option+Command+S` before the page sees it. On macOS Web, the bundle checks once while a page loads and moves `sidechat.new` to `Command+Shift+;` only while it is still the untouched official default. It makes at most one automatic edit per page load and leaves any shortcut you customized yourself alone. The one actual adaptation shows a one-time actionable notice with edit and undo actions. The bundle settings page provides the automatic-adaptation switch, the current effective key, and controls to edit, remove, or restore the official shortcut. Turning the switch off affects later loads only and does not undo an existing key.
- **Wider right-sidebar tabs** — tabs keep a minimum width of `136px`, leaving room for the side-chat title and a two-digit count next to the icon and close button.
- **Localized interface** — the bundled notices and controls ship in `en`, `zh`, `ja`, `es`, `fr`, `de`, `ru`, and `pt`.

## Compatibility

This 0.4.x line is built against DSH `0.4.0-rc.1`. The current supported range is in [`support.json`](support.json) and mirrored into `engines.dsh`, which DSH checks before installing or offering a version and when loading the profile. Inside the supported range, each feature probes the DSH APIs it needs at startup, so a missing service or changed API skips only that feature. When a newer compatible release exists, the bundle offers an inline update through DSH's Plugin Manager. A legacy or explicitly exempted install that still loads outside the declared range gets an advisory warning; local `file:`, `link:`, and Git installs remain warning-only for updates.

## Learn more

- [Detailed feature behavior and implementation notes](FEATURE-REFERENCE.md)
- [Automatic-title architecture](docs/auto-title-architecture.md)
- [Activity verification captures](docs/screenshots/activity-dsh-0.3/README.md)
- [Development notes](https://github.com/mono-kit/dsh-enhancements/blob/main/docs/sidechat-development.md)
- [Real-DSH compatibility testing](https://github.com/mono-kit/dsh-enhancements/blob/main/docs/compatibility-testing.md)

## License

MIT © mono-kit contributors. See [LICENSE](LICENSE).
