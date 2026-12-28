# DSH 选区注解 · 三方向交互原型

给 SCE 补「选中回复里的原文，直接写评论」的交互原型。三个版本使用同一套 DSH 暗色界面、同一份对话内容与同一份注解数据模型，**只改变“编辑发生在哪里”**。

**入口已定为：框选文字后，+ 出现在选区第一行的左侧留白（首行左侧槽位）**。真实 DSH 的选区浮条是「Quote text｜Side conversation」：前者由 `dsh-message-quotes` 渲染，后者由 `client-ui-sidechat` 通过 `conversation.chat.selection-actions` 子 slot 追加。原型把这两个原生动作原样留在选区上方；+ 不贴着它们，而是放在正文列左缘外、与选区第一行垂直居中的 **20px 深灰圆形按钮**（白色 +，与原生动作条同底色 `#2c2c2e`、同款 0.5px 描边与轻悬浮阴影）。亮色只留给选区高亮和编号。拖选松手只出现 + 与高亮，不直接打开编辑器；点 + 才创建注解并打开编辑器，**+ 原地变成蓝色编号徽标（1、2…），之后每条注解的编号都挂在各自选区首行的左侧**。完整样式与兼容要求见 [plus-entry.html](./plus-entry.html)。

> **原型记录，非最终交互。** 下文和 HTML 原型保留的是最初「+ 在首行左侧留白、编辑位置选 B 输入区停靠」的方案。之后经过多轮实机反馈才定下最终形态：`+` 紧贴第一个被选字符左边，点后蓝色编号出现在选区末尾；**评论输入条悬浮在所选文字上方**，只有一个圆形箭头按钮和悬停才出现的 `Enter` 添加/保存、`Cmd/Ctrl+Enter` 发送提示，没有 Add / Send / 批量发送按钮；提交后的注解**卡片**位于输入框顶部内部，点卡片可重开评论输入条；普通发送走输入框的 Enter 或发送箭头，空草稿时也可只发注解。中间那版「评论编辑器放在输入框顶部、单个对号」是误读后被否定的方案。真实插件以 [`packages/dsh-selection-annotations`](../../packages/dsh-selection-annotations/README.zh.md) 为准，修订记录见 [`direction-approved.md`](./direction-approved.md)。

先打开 [index.html](./index.html) 看总览；每一版都是纯静态 HTML + 原生 JS，可以直接点。

| 方向 | 打开 | 一句话 |
| --- | --- | --- |
| **A · 贴选区编辑** | [a-anchored.html](./a-anchored.html) | 编辑器贴着选区浮动，最接近参考图的手感；会压住相邻正文 |
| **B · 输入区停靠编辑** | [b-composer.html](./b-composer.html) | 框选后点选区首行左侧的 +，编辑在 DSH 输入区里完成；不遮挡正文 |
| **C · 行内注脚编辑** | [c-inline.html](./c-inline.html) | 编辑器在段落下方展开、把后文推开，像文稿旁注；不遮挡但会重排 |

每个页面顶部有「新建 / 草稿 / 编辑 / 已发送」四个预设状态，可以直接切换。「新建」停在第 3 段已框选、原生「Quote text｜Side conversation」动作条浮在上方、选区首行左侧的 + 已出现、编辑器尚未打开的那一刻；点那个 + 就进入评论编辑。在正文里真实拖选一个段落内的文字，也会出现同样的入口。

## 三个版本都遵守的交互约定

- **注解是对象**：编号、原文、评论、状态（未保存 / 已保存）放在同一份数据里；原文上的高亮与编号、输入区的卡片由同一份数据渲染。
- **入口**：在已结束的助手回复里拖选一段文字（单个段落内）→ 松手后选区保持高亮，DSH 原生动作条（Quote text｜Side conversation）仍按 DSH 自己的方式浮在选区上方，SCE 的 + 出现在选区第一行的左侧槽位、与第一行垂直居中。+ 是 20px 的深灰圆形按钮，底色与 0.5px 描边和原生动作条同款，轻悬浮阴影随尺寸收了一档，里面只有 11px 的白色线稿加号（点击热区扩到 28px）；不等待 hover，也不套胶囊，亮蓝只留给选区高亮和之后的编号。选区从行首开始时 + 紧贴首字左边 8px；从行中间开始时 + 留在这一行左侧槽位，**不压住前面的字**。跨段选区、用户气泡、工具输出和代码块不参与。
- **新建**：点 + 才出现评论编辑器（编辑位置按 A/B/C）→ 写评论 → **添加** 或 **发送**。评论可为空。点 + 的同时，原生动作条与 + 收起，原文由注解层自己的高亮接替浏览器选区，+ 原位变成蓝色编号徽标（1、2…）。
- **编号**：已保存和正在编辑的注解都在各自选区第一行左侧挂编号，和 + 共用同一个槽位；不是之前原型里选区右上角的小圆。
- **撤掉入口**：重新框选，原生动作条与 + 跟着新选区的首行更新（清掉之前的待评论状态）；点别处或按 `Esc`，待评论状态与 + 收起；再次框选会重新出现。
- **添加（Add）**：把注解加入输入区变成卡片，可以连续攒多条；不发送，不动输入区已有草稿。
- **发送（Send）**：立刻把当前注解发出；原型用一条「引用块 + 评论」的用户消息表示。已有草稿保持不动。发出后不保留编号标记。
- **编辑已保存的注解**：点输入区卡片 → 回到原文对应位置打开编辑器（A 浮层 / B 输入区 / C 行内）。原文高亮和编号一直保留。
- **取消 / 保存 / 删除**：取消回滚本次改动；保存只提交修改、不发送；删除同时撤掉原文标记和卡片。
- **快捷键**：评论框里 `Enter` 添加（编辑态为保存），`⌘/Ctrl+Enter` 发送（编辑态为保存），`Shift+Enter` 换行，`Esc` 取消。
- **编号与高亮是注解层自己维护的**：不依赖浏览器原生选区；焦点一进评论框，原生选区就保不住了。

## 与真实 DSH 的对接点（查过源码的事实）

- DSH 已有选区引用：`dsh-message-quotes` 注册选区交互，弹出 Quote text（引用文本）胶囊，点击后调用 `inputActions.insertQuote(text)` 把引用插入输入框；它声明了 `conversation.chat.selection-actions` 子 slot，其他插件可以在同一个胶囊里追加次级动作，拿到 `{ readText, clearSelection, dismiss }`（见 `QuoteSelection.tsx`）。**本原型不复用这个入口，也不使用它的 `selection-actions` 子 slot。**
- `client-ui-sidechat` 向同一个 `conversation.chat.selection-actions` 子 slot 注册，渲染出 **Side conversation**。所以真实界面里的「Quote text｜Side conversation」是同一个胶囊容器里的两个动作；+ 要与它们兼容，就不能再另起一个抢选区的浮层，也不能把两个原生动作挤开。
- 同一选区手势目前由 `ctx.uiConversation.interactions.dispatch` 依次询问已注册处理器，第一个调用 `open()` 的处理器胜出，后面的不会再打开自己的浮层（`interaction-registry.ts`）。因此 **+ 应该作为这块选区浮层的左侧 accessory 存在，而不是再注册一个会 `open()` 的 text-interaction surface**。要让 SCE 把 + 放在选区首行左侧而不用读取别的插件 DOM，最好由上游提供“选区浮层左侧 accessory”的扩展位置，或至少稳定暴露选区首行的 rect；它不依赖原生条的数量、顺序或语言宽度，原生动作都不在时也应留在同一左侧槽位。这一步没有在真实 DSH 里验证过。
- 输入区编辑位置仍可复用 DSH 的输入区结构（如 `conversation.composer.dock` 一类的 slot，实际以目标版本为准），但入口、注解对象与发送路径是 SCE 自己的，不复用 Quote text 的胶囊或 `selection-actions` 子 slot。
- 选区能力与定位由 `ui-chat` 的 text-interaction 统一管理：只接受单个来源块、已结束的回复文本；流式输出、工具输出、跨块选择都不参与。这也是 DSH 今天的行为。
- 输入区公开给插件的 `InputActions` 有 `insertQuote / insertText / setDraft / submit` 等，但它们都作用在同一个实时草稿上。**原型里的 Send 不碰草稿，是产品上想要的交互；实现时还需要确认有没有现成的会话级发送接口，或由上游补一条不触碰草稿的提交路径。**
- DSH 有官方语音输入插件；原型里的麦克风只是标明了占位的按钮，没有接实际能力。
- 相关源码位置（本机 checkout）：
  - `/Users/mono/code/deepseek-harness/packages/session/message-quotes/src/client/QuoteSelection.tsx`
  - `/Users/mono/code/deepseek-harness/packages/client/ui-conversation/src/client/contract/input.ts`
  - `/Users/mono/code/deepseek-harness/packages/client/ui-conversation/src/client/contract/slots.ts`
  - `/Users/mono/code/deepseek-harness/packages/client/ui-theme/src/styles/design-platform.css`

## 原型里哪些是真的、哪些是示意

**可操作（自动检查已覆盖，135 条断言）**：四态切换；拖选后选区保持高亮，原生「Quote text｜Side conversation」两个动作完整保留并仍位于选区上方；SCE 的 + 独立在正文列左缘外、距首行 8px、与第一行垂直居中，是 20px 中性深灰圆底白 +（热区 28px），不在原生胶囊内；点 + 后原生条与 + 收起，+ 原位变成蓝色编号 1（同尺寸同中心，误差 ≤1px），已有注解的编号都在各自选区首行左侧（20px 蓝底白字）；仅拖选不会弹编辑器；点 + 只引用刚选中的文字；点别处会收起待评论状态，再框选又出现；添加、发送、取消回滚、保存、移除；点卡片回到编辑；输入区已有草稿不被注解操作覆盖；`⌘+Enter` 保存；空评论可添加；toast 反馈；语音占位提示。

**示意 / 未接**：
- 对话内容、「8.8 / 2.68 份」「9 个参考」等说法和评论文案来自前面讨论里的片段，是示意数据，不接入真实会话或模型。
- 「已发送」只是在本页追加一条展示用的用户气泡，不调用 DSH。
- 原型里的「Quote text｜Side conversation」动作条只做外观示意：保留两个动作的名称、同一胶囊容器和排布，但点击只弹提示，不会真的引用或开启侧聊；真实宽度、顺序、语言以运行中的 DSH 为准。+ 不依赖这一排，它始终在选区首行的左侧槽位。
- 普通草稿发送、侧栏、插件、附件等是外壳，不参与交互；原型里的麦克风不接听写。
- 只做了中文、暗色、1440×900 的主对话单栏；没做浅色主题、侧聊窗口、移动端、跨刷新持久化。
- 原型不能证明 DSH 的文本锚点在真实流式重排下稳定 —— 真实实现里，A 的浮层定位与 C 的行内重排都要在真实消息组件里再验证。

## 截图

`shots/` 下是 `?bare=1`（隐藏原型控制条）时用 Chromium 截的 1440×900：

| 文件 | 内容 |
| --- | --- |
| `a-edit.png` / `b-edit.png` / `c-edit.png` | 编辑态主图：两处编号标记挂在各自选区首行左侧、编辑第 2 条、输入区半成品草稿 |
| `*-new.png` | 入口：第 3 段已框选，原生「Quote text｜Side conversation」浮在选区上方，选区首行左侧的 + 已出现，尚未打开编辑器 |
| `*-new-open.png` | 点 + 之后：原生动作条与 + 收起，+ 原位变成蓝色编号 1 并打开编辑器；B 在输入区，A 贴选区，C 在行内 |
| `*-draft.png` | 一条已保存注解在输入区，无编辑器 |
| `*-sent.png` | 发送后：会话里出现「引用＋评论」用户消息，无编号标记，输入区为空 |
| `overview.png` | 三方向总览页整页截图 |
| `plus-entry.png` | 入口「+」样式板整页截图（在 DSH 回复里的位置 + 四种状态 + 尺寸/动效数值） |

## 重新生成截图 / 跑检查

依赖仓库 `tools/dsh-compat-matrix` 下已有的 `playwright-core`，浏览器用系统的 Google Chrome（可用 `CHROME_PATH` 覆盖）：

```sh
node prototypes/selection-annotations/capture.mjs   # 重新生成全部截图（四态 + 点 + 后 + 总览 + 样式板）与布局指标
node prototypes/selection-annotations/verify.mjs    # 三方向交互检查（135 条断言）
```

如果改了 `prototype.js` / `prototype.css`，先跑 `verify.mjs` 再跑 `capture.mjs`。若改了 `plus-entry.html`，也要重跑 `capture.mjs` 更新样式板截图。

## 文件

```
prototypes/selection-annotations/
  index.html            三方向总览（自包含样式）
  plus-entry.html       入口「+」的样式板（位置、四态、数值、行为边界；自包含样式）
  a-anchored.html       A 入口
  b-composer.html       B 入口
  c-inline.html         C 入口
  prototype.css         三方向共用的 DSH 风格样式
  prototype.js          共用状态、渲染与交互（约 500 行）
  capture.mjs           截图与布局指标
  verify.mjs            交互断言
  brand-spec.md         DSH 暗色 token 取样与来源
  directions.md         三张方向卡（来源 / 借用规则 / 取舍）
  shots/                截图（a/b/c 各 5 张 + overview.png + plus-entry.png）
```

## 状态

原型阶段曾选定：+ 落在选区首行左侧槽位，编辑位置选 B（输入区停靠）。看到真实插件后用户先纠正为 `+` 紧贴第一个被选字符左边、编辑框浮在选区上方；中间曾误读为把编辑器放进输入框顶部（已否定）；最终依据 Codex 实际交互定为**选区上方悬浮评论输入条 + 单个圆形箭头 + 输入框顶部的已保存注解卡片 + 输入框原生发送**。原生 Quote text｜Side conversation 仍留在选区上方不动。记录见 [`direction-approved.md`](./direction-approved.md)。

真实插件已按最终纠正后的交互实现为独立 bundle：[`@monozx/dsh-selection-annotations`](../../packages/dsh-selection-annotations/README.zh.md)（0.1.0）。它与原型的产品差异：评论写在选区上方悬浮输入条里，只有一个圆形箭头（最终尺寸 294px 宽、单行约 36px 高、26px 箭头）；原文只保留编号徽标，不再绘制蓝色高亮层；编号放进对话滚动容器内的图层，随页面原生滚动；悬停编号显示内容弹窗，点击编号直接编辑，点击编辑框外部隐藏；已保存注解卡片位于输入框顶部内部，点击卡片先平滑滚到对应编号再在该选区上方打开输入条；普通发送走输入框自己的发送箭头或 Enter，把注解与已输入草稿作为一条消息发出，提示词为空时也可只发注解；发出的注解经 DSH 用户文本渲染器显示为 Codex 式反馈卡片（评论标题 + 原文摘录），不再是 quote 样式；箭头上的 `Cmd/Ctrl+Enter` 是立即发送注解、不改草稿的快捷路径。真实插件已通过 DSH 0.4.0-alpha.1 与 0.4.0-rc.1 的真实 Web 场景测试（含官方 Side chat 共存）。
