# Brand spec — DSH Web（light）

原型沿用 DeepSeek Harness Web 现有的界面语言，不另做品牌。取值来源：
`/Users/mono/code/deepseek-harness/packages/client/ui-theme/src/styles/design-platform.css`
（light tokens）与 `docs/user/guide/providers-models-page.zh.png` 的实际界面。

| 用途 | 值 |
| --- | --- |
| 应用底色 | `#ffffff` |
| 侧栏底色 | `#f9fafb` |
| 主文字 | `#0f1115` |
| 次文字 | `#61666b` |
| 弱边框 / 分割线 | `rgba(0,0,0,.04)` 的近似 `#eef0f3`；较强边框 `rgba(0,0,0,.1)` 的近似 `#e7e9ee` |
| 品牌主色（主按钮） | `#0f1115`（黑底白字），对应 `--dsw-alias-button-primary-fill` |
| 侧栏选中项 | `#ebeef2` 附近，对应 `--dsw-specific-sidebar-nav-item-active` |
| 成功 / 警告 / 错误 | `#22c55e` / `#f59e0b` / `#ec1313`（原型用可读性达标的更深文字色） |
| DeepSeek 蓝（进度/焦点） | `#4176e6`（原型中进度文字用更深一档 `#2f5ac8` 保证对比度） |

字体：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`；
路径/代码用 `SF Mono, JetBrains Mono, Consolas, monospace`。原型正文字号 ≥12px（标签），主内容 12.5–14px，
标题 21px；没有沿用 DSH 之外的字体或装饰资产。

品牌资产：原型没有绘制或仿造 DSH 的鲸鱼 logo，侧栏只用产品文字名「DeepSeek Harness」。
工作树图标等均为原型自绘的线性功能图标。「工作树」面板的图标是 branch-checkout（分支节点 + 目录框，
16px 网格、1.3px 描边），见 `icon-worktree.svg`。它替换了原先与「代码评审」过于相似的三节点 fork；
先试过 folder-git，最终按用户选择采用 branch-checkout。与 DSH 已有图标的候选比较在 `explorations/`。
