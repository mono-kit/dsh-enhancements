# Subagent 管理

这是 DSH 原生 subagent 运行时的可选增强插件。它**不引入新的 Agent 类型**：所有执行体都是原生可续聊 subagent。对于通过本插件入口启动的 subagent，插件额外保存一条自己的 `SubagentRecord`，记录派发身份、工作树和共享任务信息。

## 功能

- **Agent 工具**
  - `start_subagent`：用预先保留的 child session id 启动原生可续聊 subagent；可选已有空闲工作树作为起始 `cwd`，可选独立 Agent preset，并附带自包含的首条任务说明。
  - `list_subagents`：列出调用会话创建过的 SubagentRecord，状态从原生 Session 实时推导。
- **可选工作树放置**：安装 [`@monozx/dsh-worktree-manager`](../dsh-worktree-manager/README.zh.md) 且调用指定工作树时，先用 `place()` 预留，再以该路径启动子会话；启动失败会释放预留。不指定工作树时沿用协调者目录。
- **可选 Agent Teams 任务**：协调者根会话开启 Agent teamwork 时，`start_subagent` 会创建共享任务，并把任务 id 与认领/完成约定写进首条说明；Team 未开启则不创建任务。
- **一份原生列表，补全行详情**：DSH 原生 **Subagents** 活动区已经列出全部子会话，本插件**不**再注册第二份列表。它通过 `conversation.session.panel.activity.item.details`（key `subagents`）在原生 Subagents 行的 hover 卡片里补充 SubagentRecord 信息：状态、工作树、共享任务和派发 id；没有记录的 subagent 保持原生详情不变。
- **增量入口**：会话行尾部的活跃记录数量徽标、会话行 hover `＋` 打开新建对话框、输入工具栏左侧的 `＋ Subagent`，以及插件自己的新建 Subagent 浮层。不替换侧栏或 Workspace 浏览器。
- **认证同源 API**：Client 使用 owner-only 的 `POST /plugins/monozx-subagent-manager/api/list` 与 `/start`；每 4 秒轮询一次，窗口聚焦和启动后立即刷新。
- **Compatibility 与 upstream ledger**：Host/Client 从 `src/compat.manifest.ts` 经 `@monozx/dsh-compat` 挂载；包自己的缺口记在 [`upstream-ledger/`](upstream-ledger/)。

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

只列出 `coordinatorSessionId` 等于调用 Agent 的 Session id 的记录，返回 `{ ok: true, subagents }`。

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
await ctx.subagentManager.list({ coordinatorSessionId? }, signal?)
await ctx.subagentManager.get(subagentId, signal?)
```

SubagentRecord 写在 `~/.dsh/subagent-manager/subagents.json`（或 `DSH_SUBAGENT_MANAGER_STATE_DIR`）；对话仍在原生 Session 日志里。存储使用原子写入；加载时，已不在运行中的非终态记录会标为 canceled。

## 首版限制

- 未验证真实 DSH Web 会话中“子会话以工作树 cwd 直接启动 → 预留转占用租约”的跨插件链路。
- 新建 Subagent 对话框只列已有空闲工作树，且未按当前项目筛选；新建工作树、setup hook、选 base 仍归 DSH 运行时。
- 共享任务在原生启动前创建；若启动失败，任务可能保持 pending。SubagentRecord 会记为 failed，并释放工作树预留。
- 不新增邮箱、硬性 dispatch fencing、重试按钮、SSE、独立列表、全局看板或 Bot 层；完成通知、消息与实时状态用原生能力。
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

当前包测试使用 mock 覆盖 Host 启停/列表/状态/事件、Client store、原生行详情、组件和 compat 入口。Host 工具还已在运行中的 DSH Local Build 0.4.0-alpha.1 上冒烟：`start_subagent` 返回活跃记录，`subagent-smoke` 以 `SUBAGENT_OK` 完成，`list_subagents` 返回其 `done` 记录。真实浏览器 UI 及工作树预留到占用的转换仍待验证，见 ledger 中的 `probe`。
