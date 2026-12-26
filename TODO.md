# TODO — DSH 的 Orca 能力

方向：把 Orca 的核心编排能力拆成 DSH 原生、可独立安装的插件。`orca-lite` 只是组合 bundle，
不承载逻辑；Orca → DSH 调用链优化是独立的第二条线。

## 原则

- 按能力拆，不按“像不像 Orca”拆；每个插件能单独安装、单独有用。
- 依赖单向：`orca-lite` bundle → worker 派发 / 跨会话消息 → worktree 管理（可选）。
- 复用 DSH 现有能力：worktree 运行时、terminal、subagent、schedule、webhook、ACP；不重建。

## 插件

- [ ] **Worktree 管理**（当前）— 独立 Host 服务 + 工具。只补 DSH worktree 运行时没有的管理层：
  - 库存与检查（跨会话）
  - 带安全闸门的删除 / prune
  - worktree 状态、评论（未读标记可后置）
  - 面向其它插件的稳定服务 API
  - 看板 / 会话列表展示（后续）
  - 界面设计草案：[docs/worktree-manager-ui.md](docs/worktree-manager-ui.md)
  - 可点击原型（示意数据）：[prototypes/worktree-manager/index.html](prototypes/worktree-manager/index.html)
- [ ] **Worker 会话派发** — 新建独立 root 会话、发送 prompt、等待与续聊；worktree 只是可选的放置位置。
- [ ] **跨会话消息** — 持久 ask/reply、消息与唤醒。
- [ ] **工作区看板 UI** — 独立 Client 包。
- [ ] **orca-lite bundle** — 以上插件的 profile 组合。
- [ ] **Orca → DSH 桥接** — 独立方向：ACP 兼容性、权限、富事件、可能的常驻会话。

### 设计记录：worktree 占用租约（flock，方向已定，待实现）

- 每个 worktree 一个稳定的 gate 锁文件，放在不会被删除的目录里（不能放 worktree 内），且不 unlink
  （unlink 后新建的是新 inode，锁不住同一把锁；沿用 session.lock 的“锁后核对 inode”思路）。
- 进入：每个会话用自己的 fd 对 gate 取共享锁（`LOCK_SH | LOCK_NB`），失败就不进入；成功后长期持有。
  拿到共享锁后要校验 worktree 仍然存在且注册有效（删除方可能刚删完或崩溃留下半删状态）。
- 删除：对 gate 取排他锁（`LOCK_EX | LOCK_NB`）；拿不到就拒绝并报告持有者。拿到后保持到删除完成，
  再释放。新进入者拿不到共享锁，自动被挡住——不需要扫描锁文件。
- 用 `flock` 不用 `fcntl` 记录锁：同一 DSH 进程里多个会话时，fcntl 锁是进程级的，关闭任一 fd
  会丢掉该进程在该文件上的所有锁；flock 属于 open file description，每个会话独立 fd 才对。
- 内核不告诉谁持有共享锁：要报告“哪些会话”需要每会话的元数据文件或额外租约文件，只影响可观测性，
  不影响互斥正确性。
- 租约生命周期跟随实际 working directory：进入 worktree 前取得、离开后释放；做进 working-directory /
  worktree 层，而不是只看会话历史里的 enter 记录。
- dirty / 未合并检查与锁无关，在拿到排他锁后检查；force 不能越过仍被持有的租约。
- 依赖非阻塞共享锁：DSH 现有 `@deepseek-ai/node-addon-system/flock` 只有非阻塞独占
  `tryLockExclusive`，需要扩展（Win32 没有 flock，另需文件锁机制）。

## 已核实

- 当前 DSH `@deepseek-ai/dsh-experimental-worktree` 已经覆盖“当前会话”的 create / enter / exit、
  创建请求与恢复、归档清理、基础分支列表。
- 它没有：跨会话 / 跨仓库的通用 worktree 列表、显式删除、状态 / 评论。
- Orca 1.4.322 的 worktree 命令面：create（可带 agent）、ps、show、rm、set
  （comment / workspace-status / unread）。
