# Brand spec — DSH Web 暗色界面

这份原型不是新品牌视觉，而是长在 DeepSeek Harness Web 已有界面语言里。所有颜色、圆角、字号都从 DSH 源码和真实截图取样，不引入新的品牌资产。

## 取样来源

- 主题 token：`/Users/mono/code/deepseek-harness/packages/client/ui-theme/src/styles/design-platform.css`（`body[data-ds-dark-theme]`）与 `base.css`
- 真实界面参考：`packages/dsh-sidechat-enhancements/docs/screenshots/sidechat-auto-title.png`（1440×900，DSH 暗色双栏真实截图）
- 选区胶囊视觉：`/Users/mono/code/deepseek-harness/packages/session/message-quotes/src/client/QuoteSelection.module.css`
- 输入卡片：`/Users/mono/code/deepseek-harness/packages/client/ui-conversation/src/client/skeleton/InputBar.module.css`（`border-radius: var(--dsw-radius-panel)` = 28px、`--dsw-specific-input-major` 深色为 `rgb(44,44,46)`）
- 用户提供的三张 Codex 参考截图：选区旁的评论框、输入区注解卡片、编辑态（编号 + 高亮 + Save/Cancel/删除）。

## 用到的 token（暗色）

| 用途 | 值 | DSH 来源 |
| --- | --- | --- |
| 应用底色 | `rgb(21, 21, 23)` | `--dsw-alias-bg-base`（neutral-bluish-950） |
| 输入区 / 用户气泡底色 | `rgb(44, 44, 46)` | `--dsw-specific-input-major` / `--dsw-specific-bubble`（neutral-bluish-850） |
| 浮层 / 菜单底色（原型取近似） | `#2e2e33` | 菜单表面 `rgba(48,49,54,.64)` 在深底上的近似 |
| 主文字 | `rgb(249, 250, 251)` | `--dsw-alias-label-primary`（neutral-bluish-50） |
| 次文字 / 弱文字 | `rgb(207, 211, 214)` / `rgb(151, 157, 166)` | `--dsw-alias-label-secondary` / `-tertiary`（bluish-300 / 400） |
| 边框 | `rgba(255,255,255,.06 / .12 / .16)` | `--dsw-alias-border-l1 / l2 / l3` |
| 蓝色强调 | `rgb(122, 170, 255)` | `--dsw-static-deepseek-400`，暗色下 `--dsw-alias-button-info-fill` / `--dsw-alias-state-business-primary` |
| 标记 / 徽标底色（原型取值） | `rgba(53, 98, 199, .62)` / `#2f66d8`，白字 | 以 DSH 蓝为基色保证文字对比度；参考图里的选区蓝也属同一色相 |
| 删除危险色 | `rgb(255, 138, 132)`，hover 底 `rgba(242,90,90,.14)` | 参照 `--dsw-alias-interactive-bg-hover-danger` 的语义 |

## 尺寸与字体

- 字体：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`；等宽（快捷键提示）用 `SF Mono / JetBrains Mono / ui-monospace`。
- 正文 15px / 31px 行高（助手回复）；界面文字 12.5–14px；最小标签 11px（仅弱说明 / 时间）。
- 圆角：输入卡片 28px（`--dsw-radius-panel`），注解编辑器 20px（贴近菜单/浮层），卡片 14px，徽标/按钮胶囊 999px。
- 布局：左侧栏 264px；主列头部 52px + 标签栏 40px；聊天内容列最大宽 748px；输入卡片最大宽 780px；输入区底部居中，原型画幅 1440×900。
- 真实 DSH 截图里输入区底行有 `+ / 工作区写入 / 模型 / 圆形发送`；原型沿用同样的位置关系。

## 资产说明

- 不仿画 DSH 鲸鱼 logo：侧栏只放产品文字名「DeepSeek Harness」，左侧小方块是本次原型自绘的中性记号（三条横线），不是 DSH 官方标识。
- 图标全部是原型内联 SVG 线稿（16px 网格、1.4px 描边），未从 DSH 源复制字体图标或位图。
- 头像、照片、logo 墙均无；内容主角是对话正文、选中的原文和注解编辑器本身。

## 入口「+」的样式取值（本次新增）

入口是框选文字后放在选区首行左侧槽位的圆形「+」，不是原生胶囊的一部分、也不是段落按钮：

| 项 | 值 | 说明 |
| --- | --- | --- |
| 视觉尺寸 / 热区 | 圆 20×20px；`::before` 扩到 28×28px | 比 30px 的原生动作条小两档；圆角 999px；不再额外加深色描边 |
| 底色 / 图标 | 底色 `#2c2c2e`（与原生动作条同款 floating fill）；白色线稿加号 11px、1.7px 描边 | 和 Quote text / Side conversation 是同一种浮层材料；蓝色只留给选中高亮和编号徽标，不再给 + 填蓝底 |
| 悬浮质感 | `0 0 0 0.5px rgba(255,255,255,.16)` + `0 1px 4px rgba(0,0,0,.26)` | 描边与原生动作条一致，阴影随 20px 的体量调轻一档 |
| 位置 | 正文列左缘外：+ 右缘距正文列左缘 `8px`、与选区第一行垂直居中 | 选区从行首开始时看起来紧贴首字左侧；从行中间开始时仍在首行左侧槽位，不压住前字。原生条仍居中于选区首行上方，完全不受 + 影响 |
| 出现 | 松手后立刻出现：`150ms`，scale `0.86 → 1`、opacity `0 → 1` | 不等 hover；框选决定它出现，不需要用户先找工具栏 |
| + 悬停 | 底色 `#39393d`、图标变纯白 | 不缩放、不改阴影、无布局变化，保持和原生动作的 hover 一样克制 |
| 点击后 | 原生动作条与 + 一起收起，+ 原位变成蓝色编号徽标（20px，底色 `#2f66d8`，深色 2px 描边）；之后每条注解的编号都在各自选区第一行左侧同一槽位 | 编辑器按 A/B/C 打开；取消后恢复普通文本，重新框选才会再出现原生条与 + |
| 编号徽标 | 20×20px 蓝色圆形，白字 11px 650；左侧槽位，右缘同样距正文列左缘 `8px`，与第一行垂直居中 | 与 + 同尺寸同中心（误差 ≤1px），视觉上就是 + 原地长成了「1」；同段多条编号需要在槽位里避让，原型只覆盖单条/分行的情况 |
| 兼容对象 | 原生「Quote text｜Side conversation」：`dsh-message-quotes` 提供胶囊与 Quote text；`client-ui-sidechat` 向 `conversation.chat.selection-actions` 注册 Side conversation | 原生这一排的名称、容器、位置与宽度全部不变；+ 不去贴它、不参与其子 slot，原生动作增减或语言变化都不影响 + 的左侧槽位 |
| 键盘 focus-visible | `2px` 蓝环 `rgb(122,170,255)`、offset 2px | + 在 Tab 顺序里；原型仅监听鼠标拖选，键盘扩选未实现 |
| 无障碍名 | `aria-label="给选中的文字添加评论"`；`title="添加评论"` | 图标按钮没有可见文字标签，靠 tooltip 与可访问名说明 |

尺寸与状态样张见 `plus-entry.html` 和 `shots/plus-entry.png`。

## 截图里的说明数据

用户问「9 个参考现在一共要多少计算量？之前不是 8.8 份吗？」；助手回答使用前面讨论里出现过的「8.8 份 → 理论上的 2.68 份 / 单参考 100 个计算单位」等片段，全部为原型示意数据，不代表真实计算结论。两处注解文案是本次为演示写的。
