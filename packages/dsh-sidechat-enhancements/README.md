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
| **Compatibility and updates** | Out-of-range does not mean broken: the bundle keeps running, degrades only the features it cannot use, and automatically checks for a compatible release with an inline update path. |
| **Everyday polish** | A macOS Web shortcut that Chrome does not swallow, wider right-sidebar tabs, and eight interface languages. |

> **Out-of-range does not mean broken.** If DSH moves beyond the declared support range, the bundle still loads. Each feature probes the APIs it needs, so a changed API or missing service disables only that feature instead of taking the bundle down. The warning is advisory, and the bundle automatically checks for a newer release that supports the running DSH version, offering an inline update through DSH's Plugin Manager when one is available.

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

The Plugins page shows the running DSH version, declared support range, validated baseline, startup compatibility result, and any unavailable features. When the running DSH version is outside the declared range:

- **The bundle keeps working as far as it can.** The warning is advisory and never blocks startup. Each feature checks its required DSH APIs independently; a missing service or changed API disables only the affected feature.
- **The warning shows the facts.** It names the running DSH version, declared support, and validated baseline. Dismissal is remembered for that DSH and bundle version pair, so the warning stays quiet across refreshes.
- **Compatible updates are detected for you.** The bundle checks for the newest non-deprecated release whose own `support.json` accepts the running DSH version. When one exists and this install is registry-updatable, it offers an inline update through DSH's Plugin Manager. Even after the warning is dismissed, the background check can bring back an update offer when a compatible release appears. Local `file:`, `link:`, and Git installs remain warning-only.

![The out-of-range warning showing the running DSH version, declared support, explanation, and dismiss action](docs/screenshots/sidechat-out-of-range-warning.png)

*On an out-of-range DSH version, the warning explains the mismatch and stays dismissible without blocking the app.*

![The DSH compatibility and updates panel showing running DSH, declared support, compatibility status, and update check](docs/screenshots/sidechat-compatibility-panel.png)

*The compatibility panel puts the running build, declared support policy, and update check in one place.*

### More polish for daily use

- **macOS Web shortcut** — Chrome intercepts the official `Option+Command+S` before the page sees it. On macOS Web, the bundle checks once while a page loads and moves `sidechat.new` to `Command+Shift+;` only while it is still the untouched official default. It makes at most one automatic edit per page load and leaves any shortcut you customized yourself alone. The one actual adaptation shows a one-time actionable notice with edit and undo actions. The bundle settings page provides the automatic-adaptation switch, the current effective key, and controls to edit, remove, or restore the official shortcut. Turning the switch off affects later loads only and does not undo an existing key.
- **Wider right-sidebar tabs** — tabs keep a minimum width of `136px`, leaving room for the side-chat title and a two-digit count next to the icon and close button.
- **Localized interface** — the bundled notices and controls ship in `en`, `zh`, `ja`, `es`, `fr`, `de`, `ru`, and `pt`.

## Compatibility

This 0.3.x line is built against DSH `0.3.0-rc.2`. The current supported range is always in [`support.json`](support.json). Each feature probes the DSH APIs it needs at startup; a missing service or changed API skips only that feature. An out-of-range DSH version gets an advisory warning but is never blocked from starting, and local `file:`, `link:`, and Git installs remain warning-only.

## Learn more

- [Detailed feature behavior and implementation notes](FEATURE-REFERENCE.md)
- [Automatic-title architecture](docs/auto-title-architecture.md)
- [Activity verification captures](docs/screenshots/activity-dsh-0.3/README.md)
- [Development notes](https://github.com/mono-kit/dsh-enhancements/blob/main/docs/sidechat-development.md)
- [Real-DSH compatibility testing](https://github.com/mono-kit/dsh-enhancements/blob/main/docs/compatibility-testing.md)

## License

MIT © mono-kit contributors. See [LICENSE](LICENSE).
