# 侧聊增强

[English](README.md) · **中文**

**让 DSH 侧聊更完整：标题自己生成，状态一眼看清，安装和更新也不再摸黑。**

侧聊增强是官方实验插件 **Side chat** 的伴生增强包。创建侧聊、fork、`/side`、右侧栏标签和对话列表仍由官方插件负责；本包补齐它们周围的使用体验。

## 你能得到什么

| 能力 | 实际体验 |
| --- | --- |
| **自动标题** | 新侧聊不再一直叫 `Side conversation (1)`，而是根据第一条文字消息得到一个有意义的标题。 |
| **已关闭侧聊菜单** | 右侧栏加号直接列出已关闭的侧聊，可就地重新打开、行内重命名或归档，不用离开当前侧栏。 |
| **状态一眼读懂** | 运行中、未读和等待处理会汇总到会话列表、侧聊标签和右侧栏加号，不必逐个打开确认。 |
| **官方插件安装引导** | 官方 Side chat 缺失、停用或版本过低时，提示会说明当前状态和下一步操作。 |
| **兼容性与更新** | DSH 会拒绝或跳过生成的 `engines.dsh` 不接受当前版本的发布；在支持范围内各功能独立降级，同时自动检测兼容的新版本并给出更新入口。 |
| **日常打磨** | 不被 Chrome 截获的 macOS Web 快捷键、更宽的右侧栏标签，以及八种界面语言。 |

> **DSH 把住安装边界，支持范围内尽量降级。** DSH 会读取本包由 `support.json` 生成的 `engines.dsh`，拒绝或跳过不支持当前 DSH 版本的发布。DSH 升级后超出支持范围时，profile 会跳过本包，因此需要到 DSH 的 Plugins 页面安装兼容版本。在支持范围内，每个功能会独立检查所需的 API；接口变化或服务缺失时，只停用受影响的功能。存在兼容的更新版本时，本包会通过 DSH 自带的 Plugin Manager 提供行内更新。没有 `engines.dsh` 的旧版本或获用户显式豁免的安装即使仍在范围外加载，也会保留建议性警告与兼容更新检测。

官方 **Side chat** 插件必须在同一个 DSH profile 中安装并启用。本包会检测它；即使尚未安装，本包也会保持可用并显示安装引导。

## 安装

在 DSH Web 打开 **Plugins → Add plugin**，输入 `@monozx/dsh-sidechat-enhancements`；或者运行：

```sh
dsh plugin --profile web add @monozx/dsh-sidechat-enhancements
```

如果已有本地副本，请在包根目录（`package.json` 所在目录）运行：

```sh
dsh plugin --profile web add .
```

重新加载 DSH 后，确认 **Side chat enhancements** 与 **Side chat** 均已启用。`web` 是 Web profile 的名称；使用其他 profile 时请替换。

## 实测画面

以下画面均来自真实 DSH Web 会话，使用英文界面和本地确定性测试模型。

### 状态一眼读懂

侧聊活动会汇总到主会话行和右侧栏控件。运行中会替代未读，而不是两个点同时出现；等待你回答时会话标题旁会出现简洁提示；离开期间完成的回复会保留清晰的未读标记。之前已经看过的提醒，刷新后也会保持安静。

![会话列表、侧聊标签和右侧栏加号上的活动状态](docs/screenshots/activity-dsh-0.3/dsh-0.3-activity.gif)

*真实 DSH 0.3 Web 会话中的运行中、未读和等待处理状态。*

### 首条消息之后，它有了名字

新侧聊先显示本地化的默认标题。收到第一条文字消息后，本包会让 DSH 的 title provider 使用这条消息和侧聊自己的模型路由来命名；你自己设置的标题不会被改动。

![侧聊标签从默认的 Side conversation 标题变成自动生成的标题](docs/screenshots/sidechat-auto-title.gif)

*发出第一条消息后，默认标题被替换为自动生成的标题。*

### 已关闭的侧聊，一个加号就能找回

点击右侧栏加号，会打开当前会话下已关闭且未归档的侧聊菜单。点击一行可就地重新打开；行内操作可以重命名或归档；底部 **Start**（开始）可打开官方 Start 引导。没有已关闭的侧聊时，加号保持官方原有行为。

![右侧栏加号菜单列出已关闭侧聊，随后重新打开它](docs/screenshots/sidechat-closed-history.gif)

*关闭标签不等于丢失侧聊：它仍在加号菜单里等你。*

### 官方插件，按当前状态引导

本包在 Plugins 中的页面会显示官方 Side chat 插件的 Catalog 目标版本、最低支持版本、已安装版本与当前状态，并根据状态提供安装、启用、更新或重新激活操作。安装引导可以随时重新打开；安装进度与失败信息会出现在同一通知区域。

![官方 Side chat 插件安装引导，显示当前状态和对应操作](docs/screenshots/sidechat-install-guide.png)

*安装引导会明确说明当前状态和下一步操作。*

### 兼容性和更新，不用猜

Plugins 页面会显示当前 DSH 版本、声明支持范围、验证基线、启动兼容性结果与不可用功能。DSH 在安装发布、提示更新以及加载 profile 时都会执行生成的 `engines.dsh`：

- **不兼容的发布在插件代码运行前就被拦住。** DSH 会拒绝不接受当前版本的发布；DSH 升级后超出已安装 bundle 的支持范围时，也会在加载 profile 时跳过它。存在兼容版本时，请到 DSH 的 Plugins 页面更新本包。
- **功能只在支持范围内降级。** 每个功能会独立检查所需的 DSH API；服务缺失或接口变化时，只停用受影响的功能。
- **兼容更新会自动检测。** 本包加载后，会查找自身 `support.json` 接受当前 DSH 版本、比已安装版本更新的最新未废弃发布。运行在受支持的 DSH 上时，会显示一条可关闭的更新提示和行内操作；兼容性与更新面板也使用同一套检测。当前安装可通过 registry 更新时，由 DSH 自带的 Plugin Manager 执行更新。本地 `file:`、`link:` 与 Git 安装不提供行内操作。
- **超出范围的警告是兜底。** 没有 `engines.dsh` 的旧构建或获显式版本豁免的安装，才可能仍在范围外加载。此时会显示可关闭的警告，列出当前 DSH 版本、声明支持范围与验证基线；关闭状态按当前 DSH 版本与插件版本组合记住。即使关闭了警告，后台检测仍可在出现兼容版本时重新给出更新入口。本地 `file:`、`link:` 与 Git 安装仍只显示警告，不提供自动更新。

![超出支持范围的警告，显示当前 DSH 版本、声明支持范围、原因说明和关闭操作](docs/screenshots/sidechat-out-of-range-warning.png)

*旧版本或豁免安装仍在范围外加载时，警告会说明不匹配之处；可以关闭。*

![DSH 兼容性与更新面板，显示当前 DSH、声明支持范围、兼容性结果与更新检查](docs/screenshots/sidechat-compatibility-panel.png)

*兼容性面板把当前环境、声明的支持策略和更新检查集中展示在一起。*

### 日常使用里的细节

- **macOS Web 快捷键**：Chrome 会在页面收到按键前截获官方默认的 `Option+Command+S`。在 macOS Web 端，本包只在页面加载时检查一次，并在 `sidechat.new` 仍是未修改的官方默认时改为 `Command+Shift+;`；之后不再自动调整，也不会覆盖你自己设置过的快捷键。首次实际调整后会显示一次可操作提示，可直接修改或撤销适配。插件设置页提供“自动适配侧聊快捷键”开关、当前生效键位，以及修改、移除和恢复官方快捷键的入口；关闭开关只影响下次加载，不会改回已经设置的键位。
- **更宽的右侧栏标签**：标签最小宽度为 `136px`，为侧聊标题与两位数编号留出空间，和图标、关闭按钮排在一起更从容。
- **本地化界面**：内置通知与控件提供 `en`、`zh`、`ja`、`es`、`fr`、`de`、`ru`、`pt` 八种语言。

## 兼容性

本 0.4.x 版本线基于 DSH `0.4.0-rc.1`。当前支持范围以 [`support.json`](support.json) 为准，并镜像到 DSH 在安装、提示更新和加载 profile 时检查的 `engines.dsh`。在支持范围内，每个功能会独立检查启动时需要的 DSH API；某个服务缺失或接口变化时，只跳过受影响的功能。存在兼容的更新版本时，本包会通过 DSH 自带的 Plugin Manager 提供行内更新。没有 `engines.dsh` 的旧版本或获显式豁免的安装若仍在范围外加载，会收到建议性警告；本地 `file:`、`link:` 和 Git 安装仍只显示警告，不提供自动更新。

## 了解更多

- [详细功能行为与实现说明](FEATURE-REFERENCE.zh.md)
- [自动标题实现说明](docs/auto-title-architecture.md)
- [活动状态实机验证](docs/screenshots/activity-dsh-0.3/README.md)
- [开发说明](https://github.com/mono-kit/dsh-enhancements/blob/main/docs/sidechat-development.md)
- [真实 DSH 兼容性测试](https://github.com/mono-kit/dsh-enhancements/blob/main/docs/compatibility-testing.md)

## 许可

MIT © mono-kit contributors。详见 [LICENSE](LICENSE)。
