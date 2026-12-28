# DSH Worker 界面原型

> 实测调整：DSH 原生 Subagents 已经列出全部子会话，不再单独注册 Workers 活动区，否则同一批行会出现两次。实际实现已更名为 `@monozx/dsh-subagent-manager`：只保留原生 Subagents 列表，并在其 hover 详情里补充 SubagentRecord 信息。本目录保留的是早期设计稿。

这是上一轮确认的 UI 方向的静态原型：**保留 DSH 原生 Workspace 侧栏与对话，把 Worker 加在会话行、输入工具栏和会话面板里。**

- 打开 [index.html](index.html) 直接查看（默认深色，使用 DSH 暗色主题 token 的值）。
- 主视图截图：[overview.png](overview.png)
- 改动范围标注：[changes-overview.png](changes-overview.png)
- 新建 Worker 对话框截图：[new-worker-dialog.png](new-worker-dialog.png)
- 直接打开对话框：`index.html?dialog=1`
- 只看改动范围：`index.html?diff=1`，或看 [changes-overview.png](changes-overview.png)；未改部分压暗、仅新增 UI 被框出，压暗与编号仅为标注，不是真实界面的一部分

## 可操作的地方

- 点左栏「台词校订」行的 hover `＋`，或输入栏的 `＋ Worker`，打开「新建 Worker」对话框
- 任务、工作树可编辑；「启动 Worker」会把一条模拟的 `运行中` Worker 加进右侧列表并更新计数
- 「取消」、右上角关闭、点遮罩、按 Esc 关闭对话框
- 点标题右侧的 Session 面板开关，显示/隐藏浮动面板（自动收起/让出对话栏的留白）
- 左侧 Workspace 行可展开/折叠
- 输入框有文字时发送按钮点亮（仅视觉反馈，不发送消息）
- 工作树、Subagents、Shared tasks 只是展示；它们是 DSH 原生或既有工作树面板的入口示意

原型不含后端，Worker 行不会真的启动进程或会话。

## 与 DSH 的对应

| 原型区域 | 真实 DSH 落点 |
|---|---|
| 左侧 Workspace → 会话 | 原生 `ui-workspace` 分组浏览器，不改 |
| 会话行 hover `＋` | `sidebar.workspaces.session.row.action` |
| 会话行 Worker 徽标 | `sidebar.workspaces.session.row.trailing` |
| 会话行 hover 摘要 | `sidebar.session.row.hover` |
| 输入栏 `＋ Worker` | `conversation.input.left`，打开新建 Worker 对话框 |
| Session 面板内 Workers 活动区 | `ctx.sessionPanelActivities.register(activity)`，`id: workers`、`order: 190`，排在原生 Subagents (200) 之前 |
| 标题计数 / 折叠 / 悬停计时 / 自动收起 / 等待你状态 | 原生 `sessionPanelActivities` 自动提供 |
| Session 面板开关上的进行中计数 | 原生 Session island，由该 activity 的 running/attention 项自动驱动 |
| 新建 Worker 对话框 | `shell.overlay` |
| 打开 Worker 会话 | `uiWorkspace.openSession(childSessionId)` |
| 工作树面板 | 现有 `dsh-worktree-manager` |

视觉只使用 DSH 的 `--dsw-alias-*` 颜色与字体、字号体系，不引入新色板。Session 面板是 DSH Chat View 内的浮动/停靠面板（原生的 Environment 永远在第一节），不是新增的常驻右栏；原型里右上角的 Session 面板开关、Environment、Subagents、Shared tasks 都是原生界面，Worker 活动区只是加在同一个面板里的一项。

Worker 行使用原生 `sessionPanelActivities` 的单行样式；工作树和任务详情在真实实现里走 hover details / 展开抽屉，不另造多行卡片。

原型中用到的官方 DSH 标识来自 `apps/web/public/favicon-dark.svg`。

## 边界

- Workers 区域只显示有 `WorkerRecord` 的子会话；普通 subagent 仍在原生 Subagents 区域（原型里折叠显示）
- Worker 在工作树里运行时，工作树显示「被会话占用」；删除仍走 worktree-manager 的闸门
- 需要你 = Worker 原生 `pendingInput`；点击行打开 Worker 自己的会话处理审批/提问
- 「需要你」的琥珀色底、「运行中」的蓝色 loader 与成功/警告颜色均来自 DSH token 的语义状态

`direction-approved.md` 记录了本轮沿用的已确认方向。
