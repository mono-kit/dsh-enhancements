# Subagent 管理

扩展现有 DSH 原生 subagent 运行时，不新增 Agent 类型。通过 `start_subagent`（或新建 Subagent 对话框）启动的子会话可以带工作树起始目录和一条插件自己的 `SubagentRecord`，用于记录派发 id、工作树、共享任务与状态；普通 `subagent` 调用不受影响。任务状态由原生 subagent 事件自动结算：Team 开启时自动指派/完成任务，失败时清理；记录还可通过工具或 hover 操作硬停止、重试和归档。

原生 Subagents 活动区是唯一的子会话列表；插件只在带记录的 subagent 行 hover 卡片里补充工作树、任务、派发 id 和状态，并在会话行添加活跃数量徽标、hover `＋` 及输入栏 `＋ Subagent` 新建入口。浏览器侧不接管原生 Workspace 浏览器、对话或 Session 面板。

Host/Client 通过 compat gate 挂载；worktree-manager、Agent Teams 和 Session state 均为可选能力。试用：对一个普通 DSH 会话说“用 start_subagent 在空闲工作树里启动这个任务”，或在会话行 hover `＋` / 输入栏点 `＋ Subagent` 打开对话框。普通研究、快速委派继续用原生 subagent 工具。
