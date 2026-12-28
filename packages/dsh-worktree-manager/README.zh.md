# 工作树管理

[English](README.md) · **中文**

这是 DSH 内置 Git 工作树运行时之上的一层跨会话管理界面。本包不负责创建、进入或退出工作树——这些仍由 DSH 的新建会话工作树流程或 `enter_worktree` 工具完成；它补充库存、风险、占用、轻量元数据、带安全闸门的删除，以及面向 Worker 派发的预占与逻辑父工作树归属。

## 功能

- **左侧栏「工作树」面板**：默认汇总所有已配置工作区并按仓库分组列出关联工作树，可选用工作区筛选；支持状态筛选、改动摘要、提交时间、相对主分支的领先/落后和关联会话。
- **安全删除**：有会话持有占用租约时硬阻塞；有未提交改动时必须显式勾选确认；目录丢失时只提供「清理记录」。分支和提交始终保留。
- **状态、备注与父工作树**：每个工作树可设置四个固定状态（待办、进行中、待评审、已完成）、一条本机单行备注和一个可选的逻辑父工作树。父工作树是归属元数据，与 Git base 相互独立。
- **面向编排的放置**：把一个空闲且未被预占的工作树预留给一个将要进入的会话；可在同一次调用里记录逻辑父工作树。预占是排他的、带 TTL，阻止其他会话进入和删除工作树；预留会话真正进入时自动转成正常的占用租约。
- **会话右侧环境摘要行**：当前会话位于受管理工作树内时，显示其状态和备注；点击打开面板并展开对应行。
- **Agent 工具**：`list_worktrees`、`get_worktree`、`set_worktree_meta`、`remove_worktree`。`list_worktrees` 默认汇总所有已配置工作区，传 `workspaceId` 时只筛选该工作区。Agent 发起的删除还会走 DSH 正常审批流程。
- **兼容门**：Host 服务与 Client 界面都通过 `@monozx/dsh-compat` 按 `src/compat.manifest.ts` 挂载；必需服务只声明一次，`uiWorkspace` 是可选能力，缺失时面板仍可显示，只是不能打开或新建会话。包的官方缺口记录在 [`upstream-ledger/`](upstream-ledger/)。

## 安装

在 DSH Web 打开 **Plugins → Add plugin**，输入 `@monozx/dsh-worktree-manager`；或者运行：

```sh
dsh plugin --profile web add @monozx/dsh-worktree-manager
```

支持范围由 [`support.json`](support.json) 声明为 DSH `^0.4.0-rc.1`，根目录构建会将其镜像到 `engines.dsh`。

## 安全模型

会话在工作树内期间，会为它持有一个按会话隔离的独占原生 `flock` holder 锁。进入和删除通过每个工作树的短时 gate 锁串行化：

- 进入在持有 gate 时先取得自己的 holder，然后校验工作树目录及其 Git 登记仍然有效。
- 新建或恢复的会话会先等待其工作树租约建立，再开始排队的工作；租约无法取得时会话不会被公告为可用。
- 删除在整个操作期间持有 gate，逐个探测 holder；任何一个仍然存活就拒绝删除。
- 干净的检出不带 `--force` 删除；只有在明确确认丢弃未提交改动后才使用 force。Git 中已锁定的工作树会被拒绝，需先解锁。
- 进程崩溃后内核自动释放锁；之后的删除或库存读取会在持有 gate 时回收陈旧 holder 文件。
- 预占记录是同一工作树状态目录中的持久化 JSON。取得预占时持有 gate，因此不会与删除或其他预占竞争：有活跃 holder 时拒绝，存在活跃预占时删除也会拒绝。预留会话进入时先保留预占，等工作目录提交成功后才在 gate 内消费；提交失败会保留预占，其他会话进入会得到 `worktree-manager/reserved`。预占可显式释放，或在 TTL 到期后失效（默认五分钟、最长 24 小时），过期记录会在之后的 gate 操作中惰性清理。
- 目录切换失败只释放尝试中的新租约，保留旧租约和待消费的预占；切换成功后才释放旧租约。
- Git submodule 和嵌套的普通 Git 仓库都不会被当作 linked worktree；如果它位于 linked worktree 内，外层工作树的租约仍会保护它。

租约与预占依赖 macOS/Linux 上的原生 POSIX `flock`。其他平台仍可读取库存与元数据，但占用探测、预占和删除会明确返回“不支持”，不使用不安全的降级方案。

## 编排 API

其他插件通过进程内服务 `ctx.worktreeManager` 调用：

```ts
// 从 list()/get_worktree() 选出一个空闲的已有工作树，把它放置给即将启动的 Worker 会话。
const placement = await ctx.worktreeManager.place({
  path: worktreePath,
  owner: dispatchId,           // 本次派发尝试的幂等重试键
  label: 'Worker: fix parser',
  sessionId: workerSessionId,  // 唯一被允许进入的会话
  ttlMs: 300_000,              // 可选；默认 5 分钟，最长 24 小时
  parentPath: coordinatorPath, // 可选逻辑父工作树；传 null 清除
})

// 派发失败时释放；重复释放返回 { released: false }。
await ctx.worktreeManager.releaseReservation({
  path: worktreePath,
  id: placement.reservation.id,
  owner: dispatchId,
})
```

`reserve()` 是不带父归属变更的同一预占原语。库存行的 `reservation` 与 `meta.parentPath` 会返回这两项信息，面板也会显示；处于预占中的工作树在面板里同样无法删除。预留会话随后按 DSH 正常流程进入（例如新建会话时选择工作树，或 `enter_worktree`），进入会消费预占并取得常规租约。创建工作树和选择 Git base 仍由 DSH 运行时负责（首轮前的 `worktrees.request`）；创建完成后可用 `updateMeta({ path, parentPath })` 记录逻辑父工作树，已有工作树则交给 `place()` 一次完成。

错误是结构化的：`worktree-manager/reserved` 携带活跃预占，`worktree-manager/occupied` 携带活跃 holder，`worktree-manager/reservation-mismatch` 拒绝错误的 id/owner，`worktree-manager/invalid-parent` 拒绝不存在、指向自身或成环的父工作树。生命周期与派发顺序见 [`docs/orchestration-api.md`](docs/orchestration-api.md)。

## 真实 DSH 画面

兼容性场景在真实 DSH 0.4.0-rc.1 与临时 Git 仓库上运行。面板列出干净、有改动和缺失三种工作树；删除未提交改动前必须显式勾选确认。

![DSH 0.4.0-rc.1 中的工作树面板](docs/screenshots/dsh-0.4-panel.png)

![有未提交改动时需要勾选确认](docs/screenshots/dsh-0.4-dirty-confirm.png)

## 验证

- 单元测试使用真实临时 Git 仓库和真实原生锁，覆盖库存、风险、元数据、关联会话、多会话持有、gate 竞争、崩溃回收、占用阻塞、脏工作树确认、缺失登记清理和分支保留。编排相关测试覆盖排他预占、幂等续期与释放、进入/删除阻断、过期、多实例共享状态和父工作树校验。
- 真实 DSH 0.4.0-rc.1 兼容场景会在隔离 Web profile 中安装本包，对真实 Git 仓库打开面板、保存备注、勾选确认后删除脏工作树、清理缺失登记并截图。见 [`tests/dsh/worktree-manager.spec.mjs`](tests/dsh/worktree-manager.spec.mjs)。
- working-directory 租约钩子与 Client 环境摘要行已有单元/组件测试；目前还没有在真实 Web 会话中启动工作树会话的端到端场景。

```sh
pnpm --filter @monozx/dsh-worktree-manager test
pnpm --filter @monozx/dsh-worktree-manager typecheck
pnpm --filter @monozx/dsh-worktree-manager build
pnpm run test:dsh-compat -- --package @monozx/dsh-worktree-manager --dsh 0.4.0-rc.1
```

## 首版限制

- 租约与删除仅支持 POSIX（macOS/Linux）。
- 预占同样仅支持 POSIX，且只覆盖本机上已有的 linked worktree；不包含远端主机、自动候选选择、自动删除分支和 setup hooks。
- Host 缓存库存快照，并通过 Git/文件系统 watcher 失效；已打开的面板和会话环境摘要行通过认证的同源 SSE 流实时收到更新。手动刷新会强制重新扫描。
- 不做删除分支、PR/issue 关联、自定义状态和拖拽看板。

## 许可

MIT © mono-kit contributors。详见 [LICENSE](LICENSE)。
