# DSH 增强

[English](README.md) · **中文**

面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的增强插件、配套库和开发工具，统一维护在一个 pnpm workspace 中。

## 这是什么

主要产品是 **侧聊增强（Side chat enhancements）**：它为官方实验插件 **Side chat** 补齐自动标题、已关闭侧聊菜单、会话活动状态、安装引导、兼容性与更新面板，以及若干 Web 使用体验改进。官方 Side chat 插件必须在同一个 DSH profile 中安装并启用；即使尚未安装，本 bundle 仍会加载并显示安装引导。

仓库根目录是私有的，本身不是插件。除主 bundle 外，仓库还包含一个独立的更新入口、工作树管理与 Subagent 管理插件、三个共享库和两个独立的开发工具。`packages/`、`libs/`、`tools/` 下的每个包都有自己的版本、README 和发布周期。

## 快速开始

在 DSH Web 打开 **Plugins → Add plugin**，输入 `@monozx/dsh-sidechat-enhancements`；或者运行：

```sh
dsh plugin --profile web add @monozx/dsh-sidechat-enhancements
```

`web` 只是示例中的 profile 名，请替换为你使用的 profile。重新加载 DSH 后，确认 **Side chat enhancements** 与 **Side chat** 都已启用。功能与真实 DSH 截图见[侧聊增强包说明](packages/dsh-sidechat-enhancements/README.zh.md)。

可选：安装更新入口插件，在 DSH 内获得白名单插件的安装入口，以及其他已安装 profile 插件的兼容更新候选：

```sh
dsh plugin --profile web add @monozx/dsh-enhancements-updater
```

更新入口的每个操作都需要用户点击，启用、停用和卸载仍由 DSH 的 Plugins 页负责。它不包含任何增强 bundle，也没有增强 bundle 依赖它。

工作树管理是独立 bundle，用于查看 Git 工作树并保留分支地安全删除：

```sh
dsh plugin --profile web add @monozx/dsh-worktree-manager
```

它要求 DSH `^0.4.0-rc.1`，占用租约和删除闸门依赖原生 POSIX `flock`（macOS/Linux）。

Subagent Manager 是独立 bundle，用于扩展原生 DSH subagent：增加可选的工作树放置、持久派发记录、Agent Teams 任务绑定、启动入口，以及原生 Subagents 行的扩展详情：

```sh
dsh plugin --profile web add @monozx/dsh-subagent-manager
```

它要求 DSH `^0.4.0-alpha.1`（包含 rc.1 及后续 0.4 版本）。要把 subagent 放进独立的已有工作树，请同时安装工作树管理。

选区注解是独立 bundle，用于在助手回复里框选文字写评论，同时不改动输入区草稿：

```sh
dsh plugin --profile web add @monozx/dsh-selection-annotations
```

它要求 DSH `^0.4.0-alpha.1`。DSH 原生的 **Quote text｜Side conversation** 选区浮条完全不动；独立的 `+` 紧贴第一个被选字符左边，点开后蓝色编号出现在选区末尾，紧凑圆角评论输入条**悬浮在所选文字上方**（宽 294px、单行约 36px 高）。输入条只有一个圆形箭头（悬停显示 `Enter` 添加/保存、`Cmd/Ctrl+Enter` 发送的提示）；提交后的注解成为**输入框顶部**的编号卡片，由输入框自己的发送箭头或 Enter 连同提示词一起发出。原文上只保留编号徽标，不再画蓝色高亮层；编号位于对话滚动容器内，随页面原生滚动。悬停编号显示原文与评论预览，点击编号直接编辑，点击编辑框外部即隐藏。发出的注解显示为 Codex 式反馈卡片（评论标题 + 原文摘录），不再是 quote 样式。

## 兼容性

每个 DSH bundle 都在自己的 `support.json` 中声明版本支持策略。workspace 的生成脚本会把 `dsh.supportedRange` 镜像进 `engines.dsh`，DSH 会在安装、提示更新和加载 profile 前读取这个字段；因此支持范围外的发布会被拒绝，已安装但拒绝当前 DSH 的 bundle 会在启动时被跳过。具体支持范围以[侧聊增强的 support.json](packages/dsh-sidechat-enhancements/support.json)、[工作树管理的 support.json](packages/dsh-worktree-manager/support.json)、[Subagent Manager 的 support.json](packages/dsh-subagent-manager/support.json)与[更新入口的 support.json](packages/dsh-enhancements-updater/support.json)为准。

在支持的范围内，侧聊增强 bundle 会独立检查每个功能所需的服务和可选能力；某个接口缺失时只跳过受影响的功能。更新入口是刻意设置的例外：它的支持策略设置 `dsh.runtimeProbed` 并省略 `engines.dsh`，因此其他 bundle 被跳过后它仍能提供更新。完整策略见[架构文档](docs/architecture.md#runtime-compatibility)。

## 目录

| 目录 | 内容 |
| --- | --- |
| `packages/` | DSH 插件 bundle。每个包有自己的版本、构建、patch 和 Host/Client 入口，可以单独安装、启用、停用和卸载。 |
| `libs/` | 可发布的通用 npm 库。它们不是 DSH bundle，包名也不带 `enhancement`。 |
| `tools/` | 独立的 npm 工具和 CLI，不依赖 DSH 插件包。 |
| `docs/` | 架构、测试、兼容性测试、发布和侧聊增强开发说明。 |
| `scripts/`、`upstream-ledger/` | 仓库私有的维护脚本，以及共享的上游缺口台账说明和模板。具体台账条目由各包放在自己的 `upstream-ledger/` 目录下。 |
| `tests/` | 根目录维护脚本与台账校验的测试套件。 |
| `prototypes/` | 设计原型（如 worktree manager UI），不属于可发布的 workspace 包。 |

## 包

### 管理

- [dsh-enhancements-updater](packages/dsh-enhancements-updater/README.zh.md) — 面向已安装 DSH 插件的轻量跨版本安装与更新入口，按运行时能力探测。它检查 DSH 报告为可从 registry 更新的全部已安装 profile 插件：本仓库的白名单 bundle 按 DSH 版本线的 npm dist-tag 获得安装入口和经版本线校验的更新，其他已安装插件获得 DSH 通用的兼容更新候选。每个操作都需要用户点击；启用、停用和卸载仍由 DSH 的 Plugins 页负责。
- [dsh-worktree-manager](packages/dsh-worktree-manager/README.zh.md) — 跨会话的 Git 工作树库存、未提交改动与合并风险、原生占用租约、本机状态/备注、保留分支的安全删除、工作树面板、会话环境摘要行，以及四个 Agent 工具。
- [dsh-subagent-manager](packages/dsh-subagent-manager/README.zh.md) — 扩展原生 DSH subagent：`start_subagent` / `list_subagents` 工具、持久 SubagentRecord 元数据、可选工作树预留与起始 cwd、可选 Agent Teams 任务绑定、原生 Subagents 行的扩展详情、会话行徽标/启动动作、输入栏入口和新建 Subagent 对话框。

### 增强插件

- [dsh-sidechat-enhancements](packages/dsh-sidechat-enhancements/README.zh.md) — 主要插件 bundle：侧聊自动标题、右侧栏加号上的已关闭侧聊菜单、会话活动状态指示、官方 Side chat 安装引导与版本状态、兼容性与更新面板、更宽的右侧栏标签，以及 Web macOS 快捷键迁移。这些功能同属一个 bundle，在支持的 DSH 版本范围内各自独立降级。
- [dsh-selection-annotations](packages/dsh-selection-annotations/README.zh.md) — 在已结束的助手回复里框选文字写评论：20px 的 `+` 紧贴第一个被选字符左边，点下去在选区末尾显示蓝色编号，并在所选文字上方浮出紧凑的 Codex 式评论输入条。输入条只有一个圆形箭头，悬停才显示 Enter 添加/保存与 Cmd/Ctrl+Enter 发送的提示，没有 Add/Send 按钮；提交后的注解成为输入框顶部的编号卡片，点卡片先滚到对应编号再重开评论输入条。原文上只保留编号徽标，不再画蓝色高亮层；编号在滚动容器图层内随页面原生滚动，悬停显示内容弹窗，点击直接编辑，点击外部隐藏编辑框。输入框原生发送箭头或 Enter 会把注解散连同草稿作为一条消息发出，草稿为空时也能只发注解；箭头上的 `Cmd/Ctrl+Enter` 可立即发送注解且不改输入框草稿。发出的注解显示为 Codex 式反馈卡片而非 quote 样式。原生 Quote text / Side conversation 不受影响。

### 库

- [@monozx/dsh-compat](libs/dsh-compat/README.md) — 与 DSH 同形的运行时兼容 wrapper、能力检查和状态 store，以及零配置的构建辅助。统一插件构建会给每个命名 `apply` 导出套上包装，功能源码继续使用标准 DSH API，不需要逐插件配置。
- [@monozx/dsh-release](libs/dsh-release/README.md) — 直接读取 npm 元数据与包文件，根据每个发布版本自己的 `support.json` 找出支持运行中 DSH 版本的最新插件发布；并通过 DSH Plugin Manager 发起自更新，携带每个插件的更新回执。
- [@monozx/dsh-notices](libs/dsh-notices/README.md) — 通知中心与多来源实例/顺序管理、可复用的通知与更新警告策略（dismiss 后后台检测、更新反馈），以及包含通用通知宿主和兼容性/更新面板的 React UI 入口。

### 工具

- [@monozx/dsh-compat-matrix](tools/dsh-compat-matrix/README.md) — 真实 DSH 兼容性测试运行器与 PR 证据发布器。它读取各包自己的 `support.json`，启动隔离的对应版本 DSH Web 客户端，用确定性的本地模型运行 Playwright 场景，并把结果摘要发布到 PR。
- [@monozx/dsh-typegen](tools/dsh-typegen/README.md) — 开发期共享 CLI：读取某个包自己的 `types.config.json` 并生成该包的 `types/`。源码用 TypeScript 写在 `src/`，可执行入口指向单独构建的 `lib/` 产物。

## 开发

前置条件：Node.js 22（CI 使用的版本）与 pnpm 11.28.5（由根 `package.json` 的 `packageManager` 固定）。以下命令在仓库根目录运行：

| 命令 | 作用 |
| --- | --- |
| `pnpm install` | 安装 workspace 依赖。 |
| `pnpm run build` | 生成兼容接线和 `engines.dsh`，构建类型生成器，再构建所有包。 |
| `pnpm run typecheck` | 生成兼容接线，构建类型生成器，再对所有包进行类型检查。 |
| `pnpm test` | 先校验每个包都有测试脚本和 `tests/` 用例，再运行所有包的测试。 |
| `pnpm test:affected` | 只运行受改动影响的包及其传递依赖包的测试（`--base <ref>` 比较分支，`--list` 只预览）。 |

只操作一个包时用 pnpm 的 filter，例如：

```sh
pnpm --filter @monozx/dsh-sidechat-enhancements run build
```

把本仓库检出的侧聊增强 bundle 安装到 DSH：

```sh
dsh plugin --profile web add ./packages/dsh-sidechat-enhancements
```

其余根脚本（类型校验、兼容性矩阵、engine/compat 的生成与检查、发布等）见根 [package.json](package.json)。测试、兼容性、发布与上游台账流程见下方文档。

## 文档

- [架构](docs/architecture.md) — 包边界、运行时兼容、构建期包装与 workspace 约定。
- [测试策略](docs/testing.md) — 测试分层、受影响包规则、共享库覆盖与上游台账退役流程。
- [真实 DSH 兼容性测试](docs/compatibility-testing.md) — 兼容矩阵如何解析目标、运行场景并发布 PR 证据。
- [发布 workspace 包](docs/releasing.md) — 发布规划、changelog 规则、tag 约定和 npm 发布。
- [侧聊增强开发说明](docs/sidechat-development.md) — 构建、测试、发布、目录结构、本地化与上游更新。
- [上游缺口台账](upstream-ledger/README.md) — 共享说明与模板；具体台账条目位于各自所属包代码旁的 `<package>/upstream-ledger/`。

## 许可

MIT © mono-kit contributors。详见 [LICENSE](LICENSE)。
