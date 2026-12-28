# TODO — DSH 的 Orca 能力

方向：把 Orca 的核心编排能力拆成 DSH 原生、可独立安装的插件。`orca-lite` 只是组合 bundle，
不承载逻辑；Orca → DSH 调用链优化是独立的第二条线。

## 原则

- 按能力拆，不按“像不像 Orca”拆；每个插件能单独安装、单独有用。
- 依赖单向：`orca-lite` bundle → worker 派发 / 跨会话消息 → worktree 管理（可选）。
- 复用 DSH 现有能力：worktree 运行时、terminal、subagent、schedule、webhook、ACP；不重建。

## 插件

- [ ] **Worktree 管理**（首版已实现，路径 `packages/dsh-worktree-manager`；真实 DSH 面板/删除验证已通过，真实 Web 占用场景与跨平台仍待补）
  - [x] 库存与检查（跨会话）：汇总所有已配置工作区的仓库与 linked worktree（可按工作区筛选），读取未提交改动、提交时间、相对主分支领先/落后、关联会话
  - [x] 带安全闸门的删除 / prune：活会话占用硬阻塞、脏改动勾选确认、缺失目录只清理登记、分支与提交保留
  - [x] worktree 状态、备注：四个固定状态 + 本机单行备注（评论/未读标记后置）
  - [x] 面向其它插件的稳定服务 API：`ctx.worktreeManager`（`list/updateMeta/remove/sessionWorktree`）
  - [x] Agent 工具：`list_worktrees` / `get_worktree` / `set_worktree_meta` / `remove_worktree`（删除走 DSH 审批）
  - [x] 全局面板、默认汇总全部工作区、可选工作区筛选、筛选、删除/清理对话框、会话右侧环境摘要行
  - [x] 编排底座（第一项）：面向派发插件的预占/放置 API（`place` / `reserve` / `releaseReservation`），TTL 过期、其他会话进入与删除阻断、预留会话进入自动转为占用租约
  - [x] 逻辑父工作树归属：`parentPath` 元数据（独立于 Git base），防缺失/自身/成环校验，面板展示；`set_worktree_meta` 支持 `parentPath` / `clearParent`
  - [ ] 看板 / 会话列表展示（后续）
  - [ ] 真实 Web 会话中端到端验证“会话进入工作树 → 占用阻塞 → 环境摘要行”
  - [ ] 下一步（Orca 编排视角）：合入可行性与相对派发 base 的增量事实；新工作树 setup/就绪；规则化清理；对应 TODO 中的 Worker 派发 / 跨会话消息 / 看板
  - 界面设计：[docs/worktree-manager-ui.md](docs/worktree-manager-ui.md)
  - 可点击原型（示意数据）：[prototypes/worktree-manager/index.html](prototypes/worktree-manager/index.html)
  - 实现包：[packages/dsh-worktree-manager](packages/dsh-worktree-manager/README.zh.md)
- [x] **Subagent 管理扩展**（首版已实现，路径 `packages/dsh-subagent-manager`；真实 DSH Web 端到端仍待补）— 不新增 Agent 类型，为原生 subagent 增加可选 worktree 预留/cwd、持久 SubagentRecord、`start_subagent`/`list_subagents`、可选 Agent Teams 任务、原生 Subagents 行的扩展详情与新建对话框。
  - 实现包：[packages/dsh-subagent-manager](packages/dsh-subagent-manager/README.zh.md) · 早期设计原型：[prototypes/worker-ui](prototypes/worker-ui/)
- [x] **跨会话消息** — 初版复用 DSH 原生 subagent 的 `send_message` / `wait_agent` / 完成通知，不另建邮箱插件；类型化邮箱/优先级/确认只在原生语义不够时再评估。
- [ ] **工作区看板 UI** — 独立 Client 包。
- [ ] **orca-lite bundle** — 以上插件的 profile 组合。
- [ ] **Orca → DSH 桥接** — 独立方向：ACP 兼容性、权限、富事件、可能的常驻会话。

### 设计记录：worktree 占用租约（已实现，macOS/Linux）

原方向是单个 gate 文件上的共享/排他 flock，但 DSH 现有 `@deepseek-ai/node-addon-system/flock`
（0.1.2）只有非阻塞独占 `tryLockExclusive`。首版不修改 DSH 内核，改用只依赖独占锁的等价协议：

- 每个 worktree 有一个稳定、永不 unlink 的 gate 锁文件，放在 DSH 状态目录
  `~/.dsh/worktree-manager/worktrees/<pathHash>/gate.lock`，不在 worktree 内。
- 每个会话持有自己的 holder 文件 `holders/<sessionId>.lock` 的独占 flock，生命周期跟随实际
  working directory：进入前取得、离开并提交成功后释放；提交失败保留旧租约。多个会话可同时持有不同 holder。
- 进入顺序：短暂取得 gate → 取得自己的 holder → 校验工作树目录与 Git 登记仍有效 → 提交目录 → 释放 gate。
- 删除顺序：取得 gate 并保持到删除完成 → 逐个探测 holder（尝试独占锁）：仍被锁住即活会话并拒绝；
  拿不到锁的陈旧文件在 gate 内清掉 → 检查 dirty → `git worktree remove --force`（只删工作树，保留分支）→ 释放 gate。
- 进入者拿不到 gate 就拒绝进入；删除崩溃时内核自动释放 gate/holder，下一次进入会重新校验 worktree 是否仍有效。
- 用 `flock` 不用 `fcntl` 记录锁：同一 DSH 进程内多个会话需要各自独立的 open file description。
- 仅 macOS/Linux 支持；Windows 需要另实现文件锁机制，当前明确返回 `lease-unsupported`，不降级为不安全检查。

## 已核实

- 当前 DSH `@deepseek-ai/dsh-experimental-worktree` 已经覆盖“当前会话”的 create / enter / exit、
  创建请求与恢复、归档清理、基础分支列表。
- 它没有：跨会话 / 跨仓库的通用 worktree 列表、显式删除、状态 / 评论。
- Orca 1.4.322 的 worktree 命令面：create（可带 agent）、ps、show、rm、set
  （comment / workspace-status / unread）。
