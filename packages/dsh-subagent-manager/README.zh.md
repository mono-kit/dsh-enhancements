# Subagent 管理

这是 DSH 原生 subagent 运行时的可选增强插件。它**不引入新的 Agent 类型**：所有执行体都是原生可续聊 subagent。对于通过本插件入口启动的 subagent，插件额外保存一条自己的 `SubagentRecord`，记录派发身份、工作树和共享任务信息。

## 功能

- **Agent 工具**
  - `start_subagent`：用预先保留的 child session id 启动原生可续聊 subagent；可选已有空闲工作树作为起始 `cwd`，可选独立 Agent preset，并附带自包含的首条任务说明。
  - `list_subagents`：列出调用会话创建过的 SubagentRecord，状态从原生 Session 实时推导。
  - `stop_subagent`：硬停止一条运行中的记录（dispose 当前 activation）；`retry_subagent`：启动新的关联 child；`archive_subagent`：把已结束记录从列表视图隐藏。
- **可选工作树放置**：安装 [`@monozx/dsh-worktree-manager`](../dsh-worktree-manager/README.zh.md) 且调用指定工作树时，先用 `place()` 预留，再以该路径启动子会话；启动失败会释放预留。不指定工作树时沿用协调者目录。
- **任务自动结算**：每条 `SubagentRecord` 带一个插件自己的 `taskStatus`（`pending` → `in_progress` → `completed` / `failed` / `canceled`），由原生 `subagent/start` 和 `subagent/end` 事件驱动。Agent Teams 已开启并创建了共享任务时，插件会在启动后自动指派给 child、成功后完成、失败/取消后删除，并在启动失败时删除刚创建的任务；不再要求 child 自己维护任务板。结束时把原生 `lastAssistantMessage`、stop reason 和错误保存为 `resultSummary` / `stopReason` / `error`。
- **硬停止、重试与归档**：`stop_subagent` 会 dispose 当前活 activation 并把记录标为 canceled；`retry_subagent` 创建带 `retryOf` 和新 `attempt` 的新 child，原工作树空闲时复用；`archive_subagent` 从列表视图隐藏已结束记录，不删除 Session、日志或工作树。原生 Subagents 的 hover 详情里提供停止、重试、归档操作。
- **一份原生列表，补全行详情**：DSH 原生 **Subagents** 活动区已经列出全部子会话，本插件**不**再注册第二份列表。它通过 `conversation.session.panel.activity.item.details`（key `subagents`）在原生 Subagents 行的 hover 卡片里补充 SubagentRecord 信息：状态、工作树、共享任务和派发 id；没有记录的 subagent 保持原生详情不变。
- **增量入口**：会话行尾部的活跃记录数量徽标、会话行 hover `＋` 打开新建对话框、输入工具栏左侧的 `＋ Subagent`，以及插件自己的新建 Subagent 浮层。不替换侧栏或 Workspace 浏览器。
- **认证同源 API**：Client 使用 owner-only 的 `POST /plugins/monozx-subagent-manager/api/` `list`、`start`、`stop`、`retry`、`archive`；每 4 秒轮询一次，窗口聚焦和操作后立即刷新。
- **Compatibility 与 upstream ledger**：Host/Client 从 `src/compat.manifest.ts` 经 `@monozx/dsh-compat` 挂载；包自己的缺口记在 [`upstream-ledger/`](upstream-ledger/)。

## 界面展示

以下截图来自本包的真实 DSH 兼容场景，运行在 DSH Web `0.4.0-alpha.1` 的隔离
profile 中，使用 DSH 浅色主题。确定性 mock model 只负责触发 `start_subagent`
工具调用；工具执行、原生 subagent 运行时、Host API 和 Client 都是真实的。
该隔离 profile 没有安装可选的 worktree manager，所以第一张图中工作树控件和
Start 按钮禁用是预期结果。

### 新建 Subagent 对话框

可以从输入栏的 `＋ Subagent` 或会话行 hover 显示的 `＋` 打开。对话框使用
DSH 原生表面 token（如 `--dsw-alias-bg-layer-2`）和紧凑的原生尺度控件，
显示会话标题而不是原始 session id。没有可用工作树时禁用启动。创建共享任务
是可选项，开启后任务状态会随 Subagent 自动更新。

![使用 DSH 原生表面的新建 Subagent 对话框；无 worktree-manager 时 Start 禁用](docs/screenshots/01-dialog.png)

### 原生 hover 详情中的运行中 Subagent

插件不新增第二份子会话列表。hover 原生 **Subagents** 活动区中的一行，卡片里
会补充插件记录：Running 状态、任务 In progress、工作树隔离情况、任务标题和
派发 id。运行中的记录提供 **Stop**；侧栏会话行同时显示活跃记录数量徽标。

![运行中的 Subagent：原生 hover 卡片补充插件记录并提供 Stop](docs/screenshots/02-running-hover.png)

### 硬停止

点击 **Stop** 会通过 `stop_subagent` dispose 当前 activation。同一张 hover
卡片更新为 Canceled / Canceled，保留已经捕获的结果摘要，并为已结束记录提供
**Retry** 和 **Archive**。

![停止后的 Subagent：Canceled 状态与 Retry、Archive 操作](docs/screenshots/03-stopped-hover.png)

### 重试

点击 **Retry** 会创建新的原生 child，带有新的派发 id、`attempt: 2` 和指向
旧记录的 `retryOf`。原生 Subagents 列表保留两个 child；运行中的重试行显示
新的派发记录和 Stop 操作。

![重试后的活跃 child 显示新派发 id；两个原生 child 都保留在列表中](docs/screenshots/04-retry-running.png)

### 归档

**Archive** 只把已结束的插件记录从插件列表视图隐藏。旧的原生 child Session
仍留在 Subagents 列表和它自己的原生 hover 卡片中，只是不再附带插件详情块。
Session 日志和提交不会被删除。

![归档后的旧 child 仍出现在原生列表里，hover 卡片只保留原生详情](docs/screenshots/05-archived-old.png)

### 完成后的自动结算

重试的 child 完成后，原生 `subagent/end` 事件把记录更新为 Done / Completed，
并把结果显示在 hover 卡片的 Result 摘要里。已完成的记录提供 Archive，而不再
显示 Stop 或 Retry。

![完成的 child 显示 Done、Completed 结果摘要，并提供 Archive](docs/screenshots/06-completed-hover.png)

## 安装

在 DSH Web 的 **Plugins → Add plugin** 输入 `@monozx/dsh-subagent-manager`，或：

```sh
dsh plugin --profile web add @monozx/dsh-subagent-manager
```

要求 DSH `^0.4.0-alpha.1`（包含 rc.1 及后续 0.4 版本）。需要把 subagent 放进独立工作树时，再安装 [`@monozx/dsh-worktree-manager`](../dsh-worktree-manager/README.zh.md)：

```sh
dsh plugin --profile web add @monozx/dsh-worktree-manager
```

创建共享任务还需要 DSH 的 Agent Teams 包，并在协调者会话里开启 **Agent teamwork**。

## 记录不是新的 Agent 类型

所有执行体都是普通原生 subagent。通过 `start_subagent`（或新建 Subagent 对话框）启动的子会话只是额外拥有一条本插件持久化的 `SubagentRecord`；这条记录是扩展元数据，不是第二种 Agent。普通的 `subagent` / `subagent_fork` 照常工作，只是没有这条记录和额外的 hover 详情。

原生 `subagent/start` 和 `subagent/end` 事件更新记录；读取时用 Session controller 的原生 `pendingInput` 推导 `attention`。完成通知、`send_message`、`wait_agent` 和 Agent Teams 任务仍由原生机制负责；本插件不新增邮箱。

## 工具参数

### `start_subagent`

| 参数 | 必填 | 含义 |
|---|---|---|
| `task` | 是 | 作为 subagent 首条消息的完整任务说明 |
| `title` | 否 | subagent 与共享任务的短标签；默认取 task 第一行 |
| `name` | 否 | 原生 subagent 名（`[a-z][a-z0-9-]{0,31}`，非 `lead`）；默认 `subagent-<id>` |
| `worktree` | 否 | 已有空闲工作树目录；先经 worktree manager 预留，再作为子会话 `cwd` |
| `agentPreset` | 否 | 独立 preset；要求进程内 provider 支持 preset |
| `trackTask` | 否 | Team 开启时是否创建共享任务；默认 `true` |

返回 `{ ok: true, subagent }` 或 `{ ok: false, error: { code, message, details? } }`。

### `list_subagents`

只列出 `coordinatorSessionId` 等于调用 Agent 的 Session id 且未归档的记录，返回 `{ ok: true, subagents }`。

### `stop_subagent`、`retry_subagent`、`archive_subagent`

都接受调用会话自己派发的 `id`。`retry_subagent` 还可带替换的 `worktree`（空字符串表示重试时不放工作树）和 `name`。停止只适用于 starting/running 记录；重试要求记录已结束；归档要求已结束，只从列表视图隐藏，仍可通过 `get` 读取。原生 `interrupt_agent` 仍是软中断控制。

## UI 位置

聊天视图内可浮动/停靠的 **Session 面板**（第一节固定为 Environment）承载原生 **Subagents** 活动区。它是唯一的子会话列表，本插件不另造一份重复的子会话列表；只补充带 SubagentRecord 的行的 hover 详情，并增加下面这些入口：

| 界面 | DSH 槽位 / 服务 |
|---|---|
| 活跃记录数量徽标 | `sidebar.session.row.trailing` |
| hover 启动按钮 | `sidebar.workspaces.session.row.action` |
| 输入栏 `＋ Subagent` | `conversation.input.left` |
| 原生 Subagent 行的详情 | `conversation.session.panel.activity.item.details`，key `subagents` |
| 新建 Subagent 浮层 | `shell.overlay` |

对话框只列出 worktree manager 返回的空闲且未预留的工作树（覆盖它支持的各个工作区）。manager 未加载或没有空闲工作树时，对话框禁用启动；会话仍可以直接调用 `start_subagent` 且不传工作树。

## Host API

Host 服务是 `ctx.subagentManager`（也导出为 `SubagentManagerService`）：

```ts
await ctx.subagentManager.startForAgent(parentAgent, { task, title?, name?, worktree?, agentPreset?, trackTask? }, signal?)
await ctx.subagentManager.start({ coordinatorSessionId, task, worktree? }, signal?)
await ctx.subagentManager.list({ coordinatorSessionId?, includeArchived? }, signal?)
await ctx.subagentManager.get(subagentId, signal?)
await ctx.subagentManager.stop(subagentId, signal?)
await ctx.subagentManager.retry(subagentId, { worktree?, name? }, signal?)
await ctx.subagentManager.archive(subagentId)
```

SubagentRecord 写在 `~/.dsh/subagent-manager/subagents.json`（或 `DSH_SUBAGENT_MANAGER_STATE_DIR`）；对话仍在原生 Session 日志里。存储使用原子写入；加载时，已不在运行中的非终态记录会标为 canceled。

## 首版限制

- 未验证真实 DSH Web 会话中“子会话以工作树 cwd 直接启动 → 预留转占用租约”的跨插件链路。
- 新建 Subagent 对话框只列已有空闲工作树，且未按当前项目筛选；新建工作树、setup hook、选 base 仍归 DSH 运行时。
- Agent Teams 任务同步是尽力而为：需要协调者 Agent 仍在线且任务可修改。Team 未开启时插件自己的 `taskStatus` 仍会记录派发状态。Agent Teams 没有 failed/canceled 任务状态，所以失败或取消的任务会被删除；如果存在依赖任务导致无法删除，Team 任务会保留，而 SubagentRecord 仍记录失败。
- 硬停止会 dispose 已捕获的 activation；工作树 holder 的释放随后依赖原生 agent 释放与 worktree-manager 钩子，这条组合路径尚未在真实 DSH Web 会话验证。重试仅在原工作树空闲时复用；旧 child 仍占用时请指定其他空闲工作树。
- 不新增邮箱、永久 dispatch fencing、SSE、独立列表、全局看板或 Bot 层；停止/重试/归档通过工具和原生 hover 详情操作提供，还不是完整的管理面板。完成通知、消息与实时状态用原生能力。
- Client 每 4 秒轮询，`pendingInput` 的 attention 状态最多延迟约 4 秒；聚焦窗口和启动后会立即刷新。

## 开发与验证

```sh
pnpm --filter @monozx/dsh-subagent-manager test
pnpm --filter @monozx/dsh-subagent-manager run typecheck
pnpm --filter @monozx/dsh-subagent-manager run build
pnpm run check:upstream
pnpm run check:api
pnpm run check:compat
```

当前包测试使用 mock 覆盖 Host 启停/列表/状态/事件、延迟注册的 HTTP 路由、任务自动结算与控制、Client store、原生行详情和组件。

真实 DSH Web 场景位于 `tests/dsh/subagent-manager.spec.mjs`，覆盖两个声明的能力 `subagent-host` 和 `subagent-ui`：

```sh
pnpm run test:dsh-compat -- \
  --package @monozx/dsh-subagent-manager \
  --profile full --scenario subagent-manager-ui --slow-ms 20000 \
  --out .cache/dsh-compat/sm-ui-full
```

场景会为每个 DSH 目标把打包后的插件装进隔离 profile。确定性 mock model 只负责让协调者在第一轮选择 `start_subagent` 工具；工具执行、原生 subagent 运行时和 Client 都是真实的。场景断言真实对话框使用 DSH 原生表面 token、不显示原始 session id，验证两个对话框入口、原生 Subagents 行和侧栏徽标、hover 详情、Stop / Retry / Archive、完成后自动结算及持久化的结果摘要，并输出 6 张截图和 `report.html`。

已记录的结果：**6/6 通过**，覆盖声明范围内所有已发布的 DSH 版本——`0.4.0-alpha.1`、`0.4.0-alpha.2`、`0.4.0-alpha.3`、`0.4.0-rc.1`、`0.4.0-rc.2`、`0.4.1-alpha.1`；每个目标 6 张截图，无页面或控制台错误。`0.4.1-alpha.1` 使用 Agent Mode，协调者通过 `run_code` → `tools.start_subagent(...)` 调用同一个真实 Host 工具。

矩阵只安装声明的依赖，因此这个隔离 profile 没有 `worktree-manager`：测试断言对话框的工作树控件和 Start 按钮处于禁用状态。真实工作树的预留→租约转换、Agent Teams 任务同步的实际运行，以及硬停止后 worktree holder 的释放，仍未由这条真实 DSH 场景覆盖。
