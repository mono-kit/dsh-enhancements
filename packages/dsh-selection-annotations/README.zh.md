# 选区注解

[English](README.md) · **中文**

在助手回复里框选文字，像 Codex 一样直接在旁边写评论：**评论输入条悬浮在所选文字上方**，提交后的注解作为**编号卡片显示在输入框顶部**，再由输入框自己的发送箭头或 `Enter` 随消息一起发出。

![紧贴选区文字的 +，原生选区动作保持不变](docs/screenshots/01-plus-before-selection.png)

## 能做什么

- **`+` 紧贴选区左边——只针对助手回复**：在已结束的助手回复里框选文字后，第一个被选字符的正左边（间隔 6px）出现 20×20px 的中性 `+`，与被选行垂直居中。**用户消息永远不会出现 `+`**；控制器会拒绝任何来源/行不是助手回复的选区。DSH 原生的 **Quote text｜Side conversation** 浮条保持原样。提交后的注解**只保留编号徽标**，插件不再在原文上画蓝色高亮层。
- **悬浮在文字上方的评论输入条**：点 `+` 后，所选文字末尾出现蓝色编号徽标，同时一个紧凑圆角评论输入条**悬浮在选区上方**：单行仅 **294px 宽、约 36px 高**，配 26px 箭头按钮；渲染在全局 overlay 里，不在输入框卡片内。上方空间不足时翻到选区下方；滚动/缩放时跟随选区，并限制在视口内。
- **只有一个圆形箭头按钮，没有 Add / Send 按钮——而且注解块会立即生成**：点 `+` 时，输入框顶部会**立刻生成注解块**（编号 + 原文摘录），即使还没写任何评论。输入条里只有可选的评论输入框和一枚圆形向上箭头按钮；点箭头或按 `Enter` 保存可选评论。`Shift+Enter` 换行；`Esc` 丢弃未保存的评论文字，但保留已经生成的注解块。输入框草稿保持原样。
- **箭头悬浮提示**：仅对 `+` 首次打开的紧凑输入条，鼠标悬停或键盘聚焦在箭头上时才显示小弹窗：`Add  Enter`、`Send  ⌘/Ctrl+Enter`。移开/失焦后弹窗不渲染。再次编辑已生成的注解时切换成第二次的**编辑卡片**，底部提供明确的删除 / 取消 / 保存控件，不再显示箭头。
- **点击外部隐藏编辑框**：在悬浮输入条之外的任意位置按下指针都会关闭它。注解块已经存在；新写或修改过的评论会保存到卡片，不丢输入；未写评论的注解也保留它的原文引用块。
- **编号跟随原生滚动且可交互**：蓝色编号徽标渲染在一个挂到对话滚动容器内部的零尺寸图层里，使用滚动内容坐标定位，因此由浏览器随正文一起原生滚动，不再靠主线程追滚动事件。图层位于普通对话内容之上、但**低于 DSH 的 sticky 输入框座位**，所以原文滚到输入框后面时，编号也会被输入框盖住，不会浮到输入框占位文字上。点击编号会立即打开对应编辑框；悬停/聚焦编号会显示内容弹窗（`注解 N`、原文摘录、评论）。
- **已保存卡片位于输入框顶部**：提交后的注解显示为输入框顶部的紧凑编号卡片，输入框的占位提示、草稿和工具栏仍在下面正常显示。点击卡片会**先把对话滚动到对应编号处**（瞬时、确定性滚动到可见对话视口中部附近），等布局稳定并修正一次滚动目标后，再在原选区上方重新打开注解。第二次打开的是更宽的**编辑卡片**，预填已有评论，底部工具栏提供：垃圾桶**删除**、**取消**、**保存**。保存（或 `Enter`）提交修改并关闭；取消或 `Esc` 丢弃未提交的评论修改，注解块保持不变；删除会同时移除注解卡片、编号和输入框里的条目。`Cmd/Ctrl+Enter` 仍可立即发送全部已保存注解而不碰输入框草稿。滚动不依赖平滑滚动动画是否结束；连续快速点击只让最后一次请求在最终位置打开编辑卡片。紧凑卡片上的 `×` 也可移除卡片；剩余卡片和标记自动重排编号。
- **发出的注解是 Codex 式卡片**：输入框原生发送（发送箭头或 `Enter`）和箭头上的 `Cmd/Ctrl+Enter` 快捷发送都使用同一套 Codex 式结构化注解块（`# Response annotations:` 标题、说明、以及 `<response-annotations>` 内的 JSON 数组）。插件通过 DSH 的 `conversation.user.text.node` slot 注册用户文本渲染器，把该块解析回发出消息里的紧凑反馈卡片：气泡图标 + 评论标题，下面是原文摘录。这些消息不再使用默认蓝色用户气泡或原生引用 / quote 样式，卡片下方可跟正常输入的提示词；原始标题、标签和 JSON 不会显示，但模型仍能读到清晰文字与结构化 JSON。
- **输入框发送会带上注解，且不会闪出 JSON**：在输入框按普通 `Enter` 或点发送箭头时，插件接管这次提交，立刻清空输入框里可见的提示词，再通过会话级 conversation 服务发出**一条普通消息**：前面是结构化注解块，后面是你输入的提示词。结构化块永远不会写进可见草稿，所以输入框不会短暂变成 JSON。没有输入提示词时，发送箭头保持可用，能只发已保存注解，输入框占位提示仍可见。
- **`Cmd/Ctrl+Enter` 只发送注解**：在悬浮评论输入条里按会先保存评论，再把所有已保存注解立即发出；在输入框里按会接管加速提交，只发送已暂存的注解散。两处都通过 `conversation.send` 发送结构化块，**完全不读取、不发送、不清除输入框草稿或附件**。
- **与原生动作兼容**：插件不注册进 DSH 的 Quote text 胶囊、不读写它的 DOM，也不抢占选区交互。**Quote text** 与 **Side conversation** 都能照常使用。真实环境分别在 DSH `0.4.0-alpha.1` 与 `0.4.0-rc.1` 上装官方 `@deepseek-ai/dsh-client-ui-sidechat` 实测通过。
- **主题自适应**：悬浮输入条、已保存卡片、发出的注解卡片、箭头、悬浮提示与编号内容弹窗使用 DSH 主题 token；下面真实截图使用 DSH 浅色主题。

| 悬浮在选区上方的评论输入条 | 悬停唯一箭头时的提示 | 输入框顶部的已保存注解卡片 |
| --- | --- | --- |
| ![紧凑的悬浮评论输入条，位于选区上方，蓝色编号在选区末尾](docs/screenshots/02-floating-comment-pill.png) | ![箭头上方的悬浮提示：Add Enter，Send Cmd/Ctrl+Enter](docs/screenshots/03-arrow-hover-help.png) | ![输入框顶部内部的一张已保存注解卡片](docs/screenshots/05-saved-card-in-composer.png) |

| 输入框里的两张已保存卡片 | 再次编辑已保存卡片：删除 / 取消 / 保存 | 只有注解：占位提示与发送箭头保持 |
| --- | --- | --- |
| ![输入框顶部内部的两张编号注解卡片](docs/screenshots/06-two-cards-in-composer.png) | ![第二次编辑卡片位于选区上方，底部有删除、取消与保存控件](docs/screenshots/07-saved-card-edit-controls.png) | ![只有注解时输入框仍显示占位提示，发送箭头可用](docs/screenshots/09-annotations-only-ready.png) |

![原生发送后的消息同时包含注解与输入框草稿](docs/screenshots/08-native-send-with-annotations.png)

![点击已保存卡片先滚动到对应编号，再在该选区上方打开评论输入条](docs/screenshots/10-reveal-before-edit.png)

![悬停编号显示内容弹窗：注解编号、原文摘录与评论](docs/screenshots/12-badge-hover-content.png)

![快捷发送两条注解后，发出的用户消息中显示两张 Codex 式反馈卡片](docs/screenshots/13-quick-send-two-cards.png)

![在输入框按 Cmd/Ctrl+Enter 只发送已暂存的注解，Keep this draft 仍留在输入框](docs/screenshots/14-composer-cmd-enter-annotations-only.png)

## 安装

要求 DSH `^0.4.0-alpha.1`（已在 `0.4.0-alpha.1` 与 `0.4.0-rc.1` 上验证）。

在 DSH Web 打开 **Plugins → Add plugin**，输入 `@monozx/dsh-selection-annotations`；或者运行：

```sh
dsh plugin --profile web add @monozx/dsh-selection-annotations
```

从本仓库安装：

```sh
dsh plugin --profile web add ./packages/dsh-selection-annotations
```

如未自动启用，在 Plugins 中启用 **选区注解**。Client 端注册一个全局 overlay 入口（`+`、原文编号和悬浮评论输入条）和一个 `conversation.input.overlay` 入口（输入框卡片内部的已保存卡片）；Host 端故意为空实现。

## 使用

1. 在已结束的助手回复里框选同一段 Markdown 内的文字（行中间也可以）。原生 Quote text / Side conversation 可以同时出现；`+` 是第一个被选字符正左边的独立控件。
2. 点 `+`。蓝色编号出现在所选文字末尾，圆角评论输入条悬浮在选区上方。
3. 点 `+` 时输入框顶部已经生成注解块。写评论（可不填）；点唯一的箭头、按 `Enter` 或点击外部都会保存可选评论并关闭输入条。`Shift+Enter` 换行；`Esc` 关闭但不保留未保存的评论文字，注解块仍在；`Cmd/Ctrl+Enter` 立即发送。悬停箭头可看 `Enter` 添加、`Cmd/Ctrl+Enter` 发送。
4. 有已保存卡片后，像平常一样输入提示词并按 `Enter` 或点输入框发送箭头。发出的消息先包含 Codex 式结构化注解块，再跟你的提示词；在对话里它渲染成反馈卡片（评论标题 + 原文摘录），不是引用块样式。也可以只发注解：提示词留空，直接点保持可用的发送箭头或按 `Enter`；或者在输入框已有草稿时按 `Cmd/Ctrl+Enter`——这个加速快捷键只发已暂存注解，草稿保持不动。
5. 点已保存卡片或编号可重新编辑：对话先滚动到该注解的编号处，然后更宽的编辑卡片在原选区上方打开，带删除、取消、保存。保存（或 `Enter`）提交修改；取消或 `Esc` 丢弃未提交的评论修改，注解块保留；垃圾桶删除注解与编号。

## 行为与边界

- **自动并入提示词只针对纯文本草稿。** 提交时注解栏会检查：输入框草稿是纯文本，没有原生 Quote 胶囊或 `@` 引用 chip，不以 `/` 开头，没有 IME 组合输入，也没有打开的候选菜单。对于无附件的纯文本草稿，插件用 `InputActions.setDraft('')` 立刻清空可见草稿，把组合好的结构化消息直接通过会话级 conversation 服务发出，被接受后移除注解；如果发送失败，会恢复原提示词（除非用户已开始输入新内容），注解继续保留。对斜杠命令、含内联引用 chip 的草稿、或含原生 Quote 胶囊的草稿，卡片栏会保留，注解**不会**合并；请改用悬浮箭头上的 `Cmd/Ctrl+Enter` 快捷发送（草稿完全不变），或移除 chip/命令后再发。这是接入 DSH 公开输入框、又不替换其语义草稿时的有意安全边界。
- **输入框发送的接入方式**：已保存卡片栏使用公开的 `conversation.input.overlay` slot、会话级 conversation 服务的 `send` 与 `InputActions.setDraft`，并配合 DSH 0.4.0 的输入框 DOM 标记（`[data-composer-card]`、`[data-composer-input]`、`[data-composer-quote]`，以及原生发送按钮的 `aria-busy` / `aria-haspopup` 属性）。插件在 window 捕获阶段接管发送箭头点击 / Enter，并阻止原生处理再次提交。结构化 JSON 块永远不会写进可见草稿。**带附件**的草稿仍必须走原生输入机（附件由它序列化）：只有这个回退路径会临时写入组合草稿，同时给卡片标记 `data-dsh-sa-injecting`，由 CSS 把编辑区文字设为透明直到提交结算，所以这条路径也不会闪出 JSON。插件为输入框卡片顶部预留卡片高度，并通过作用域限定在带注解输入框上的属性/样式让空草稿时的发送箭头保持可用。以上已在 `0.4.0-alpha.1` 与 `0.4.0-rc.1` 真实运行验证；升级 DSH 后请重跑真实场景。
- **快捷发送与原生发送是两条路径**：`Cmd/Ctrl+Enter`——在悬浮箭头上或输入框里——通过 `ctx.sessions.scope(sessionId).get('conversation').send(text)` **只把已保存注解散**作为独立的结构化消息立即发出，不读取也不修改输入框草稿或附件；在悬浮箭头上会先提交/保存当前评论。输入框的普通 `Enter` / 发送箭头则把注解散和当前提示词合成**一条**消息发出。
- **发送与焦点修复**：仅有附件、草稿为空时点击发送箭头也会连同注解一起走遮罩的原生回退，不再漏发注解；DSH 处于忙碌 Steer 发送模式时，带注解的普通发送同样走原生输入路径以保留 Steer 语义。所有发送入口共用按会话的在途闸门，重复发送会给出提示而不会重复投递；悬浮编辑框快捷发送失败时会保持编辑器展开并显示错误，原注释可重试。保存注解后只聚焦注解所属会话的输入框（包括右侧 Side chat）。
- **已发送消息的渲染**：客户端渲染器匹配本插件发出的精确结构化块（`# Response annotations:` + 说明 + `<response-annotations>[…]</response-annotations>`），通过 `uiConversation.userText` 注册文本规则，并在 `conversation.user.text.node` 上注册按 key 分发的渲染器。插件用作用域限定的 `:has(.dsh-sa-sent)` 样式去掉默认彩色用户气泡，让卡片本身成为消息表面。插件安装前已发送的消息、或手动改成其他格式的块，会回退为普通原始用户文本。该实现使用公开的 DSH 文本规则与 slot API，已在 0.4.0-alpha.1 / rc.1 上验证。
- **标记位置与原生滚动**：选区从行中间开始时，`+` 可能压住前一个未选中字的一小部分；位于选区末尾的编号徽标也可能压住后面的文字。这两处都是要求的 Codex 式位置。原文上不再绘制任何蓝色透明高亮层。编号通过 portal 放进**对话滚动容器内部**的零尺寸图层，并用滚动内容坐标定位，所以原生/合成器滚动会直接带着编号随正文移动，不再有主线程追帧延迟；每帧与 ResizeObserver 只用于跟布局回流，并在 React 替换滚动容器时把图层重新挂回。点击编号直接打开编辑器；悬停/聚焦显示内容弹窗；点击外部隐藏编辑框（提交已写文字，丢弃空的新注解）。悬浮输入条优先放在选区上方，并被限制在视口内。
- **只在浏览器内存中。** 注解/卡片不写入 Session 日志或持久化存储；发送、移除、插件卸载或重载后消失。编号锚在实时 DOM `Range` 上：如果聊天 DOM 节点被整体替换，已保存卡片仍会在所属会话的输入框上方打开编辑器并可发送，只是编号徽标会暂时不显示。未提交的评论会在键盘切换卡片或会话时像点击外部一样提交，不再丢失或遗留隐藏的新注解；取消 / Esc 仍只丢弃未提交的修改。代码块语言标签、Copy 按钮等排除装饰既不提供 `+`，也不会进入引用文本；快捷发送提示会随滚动和缩放重新定位。
- **可选中的范围**：仅限已结束的助手回复里的 Markdown（新版 `data-chat-flow-kind="assistant"`；0.4.0-alpha.1 / rc.1 是 `assistant-step`）。用户气泡、思考过程、工具输出、流式文本、跨两个 text-interaction 来源的选区不会出现 `+`。
- v1 没有语音按钮。`+` 的视觉直径 20px、点击热区 28px；悬浮箭头是紧凑输入条内的 26px 圆形按钮。

## 验证

- 单元测试：`pnpm --filter @monozx/dsh-selection-annotations test`（22 项：结构化注解序列化与解析、用户文本规则、输入框消息组合、摘要边界、发送策略/闸门与会话注解 store）。
- 类型 / 构建：`pnpm --filter @monozx/dsh-selection-annotations run typecheck && pnpm --filter @monozx/dsh-selection-annotations run build`。
- 真实 DSH Web：`pnpm run test:dsh-compat -- --package @monozx/dsh-selection-annotations --dsh 0.4.0-alpha.1 --scenario selection-annotations --skip-build`（`--dsh 0.4.0-rc.1` 同样通过）。
  场景启动隔离的 DSH Web 与确定性本地 mock 模型，在真实助手 Markdown 的行中选区上验证：在**用户消息**里选中文字绝不会出现 `.dsh-sa-plus`——只有助手回复可注解；`+` 位于第一个被选字符正左边；点击后蓝色编号位于选区末尾，紧凑圆角评论输入条（宽 294px、单行高不超过 48px）悬浮在所选文字上方（不在输入框卡片内），而且**还没写任何评论时 `[data-composer-card]` 里已经出现引用原文的注解块**；文本框获得焦点且只有一个 26px 箭头按钮；文档中没有 `.dsh-sa-mark` 蓝色高亮层；未悬停箭头时没有提示，悬停后其上方出现 Add 与 Send/Enter 提示，移开鼠标后消失；按 Enter 或点箭头关闭输入条并保存编号卡片，草稿保持不变；点击外部隐藏输入条，新写的评论保存为卡片，没有写评论时也保留已经生成的引用块；把对话滚离某张卡片的编号后点击该卡片，场景确认对话先滚回编号可见处，再在原选区上方打开第二次编辑卡片，预填已有评论且恰好有三个控件：删除（垃圾桶）、取消、保存；保存关闭且评论保持，取消丢弃修改后的评论但保留已保存块，垃圾桶同时删除输入框卡片和原文编号；**同步连续快速点击卡片三次**仍只滚到编号并在最终稳定位置打开一次编辑卡片；点击可见编号立即打开编辑器且不滚动；悬停编号显示包含编号、原文与评论的内容弹窗，移开后隐藏；同一任务内的滚动检查确认位于 `[data-dsh-sa-layer]` 滚动容器图层中的编号随原文原生对齐；在发送箭头、输入框 Enter、只有注解时点箭头以及箭头快捷发送期间用 `MutationObserver` 记录输入框所有文本变化，断言结构化标题、标签与 JSON 从未出现在输入框；发出的消息通过 `[data-dsh-sa-sent]` 渲染为注解卡片，显示评论与原文，不显示原始 JSON 或默认彩色用户气泡——单条发送显示一张卡片，快捷发送的批量显示两张卡片；输入框**发送箭头**与普通 **Enter** 都把注解散和已输入的草稿作为一条消息发出并清空卡片栏；只有注解时占位提示保留、发送箭头保持可用，点击后只发注解；已保存编辑卡片上的 `Cmd/Ctrl+Enter` 立即发送全部已保存注解，同时输入框草稿保持不变；最后在**输入框里按 `Cmd/Ctrl+Enter`** 时只把已暂存的注解（`annotation seven`）作为独立消息发出，`Keep this draft` 既不会发送也仍保留在输入框中，卡片栏与编号清除且不闪 JSON。另在两个 DSH 版本上分别安装官方 Side chat 插件重跑，确认原生 Quote text / Side conversation 与 `+` 共存；本包对 Side chat 没有运行时依赖。

## 目录

```
src/index.ts                         Host 空入口
src/client/index.tsx                 Client 入口、动作与 slot 注册
src/client/selection-controller.ts   选区跟踪（不动原生浮条）
src/client/dom.ts                    助手来源校验、+ 与末尾编号的几何
src/client/Overlay.tsx               shell.overlay：+、portal 到滚动容器图层的编号、悬浮编辑器
src/client/BadgeHoverCard.tsx        编号悬停/聚焦时的内容弹窗
src/client/FloatingEditor.tsx        首次紧凑评论输入条 + 第二次带删除/取消/保存的编辑卡片
src/client/ComposerTray.tsx          conversation.input.overlay：已保存卡片与原生发送桥接
src/client/reveal.ts                 重开编辑器前瞬时滚动到对应编号并校正布局
src/client/SentAnnotations.tsx       conversation.user.text.node：已发送注解的 Codex 式卡片
src/client/sent-rule.ts              解析已发送结构化注解块的用户文本规则
src/client/store.ts                  浏览器内存中的会话注解状态
src/client/model.ts                  结构化注解块序列化/解析、Markdown 辅助与消息组合
src/client/styles.ts                 主题 token CSS（插件注入）
tests/model-store.spec.ts            Vitest 单元测试（22 项）
tests/dsh/selection-annotations.spec.mjs  真实 DSH 兼容场景
```

## 许可

MIT © mono-kit contributors。见 [LICENSE](LICENSE)。
