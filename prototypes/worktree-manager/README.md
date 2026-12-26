# Worktree 管理 · 界面原型

直接打开 `index.html` 就能点。纯静态 HTML，没有后端；里面的工作树、会话、改动数字都是示意数据。
`session.html` 是会话右侧「环境」摘要行的静态示意。

## 原型覆盖

- 全局面板「工作树」：列表、筛选、展开/收起、状态下拉、备注编辑、复制路径、会话链接。
- 删除流程：被会话占用（硬阻塞）、有未提交改动（勾选确认后按钮可用）、干净空闲（直接确认）、
  缺失工作树（清理记录）、删除后的 toast。
- 其他状态：空工作区、读取中的骨架屏、读取失败与重试。
- 会话右侧「环境」里的工作树摘要行（`session.html` + 截图）。
- 没有画：暗色主题、筛选无结果、会话面板的其它 section、移动端。
- 「工作树」面板图标：自绘的 branch-checkout（分支 + 目录框），见 `icon-worktree.svg`；
  与 DSH 已有图标的比较图在 `explorations/`。

## 可以试的操作

- 点击行展开/收起；展开后改状态下拉、改备注、点「复制」。
- 点「删除工作树…」：第 1 行被占用，只能取消；第 3 行有改动，要勾选后才能删除；第 2 行干净可以直接删。
- 筛选 `使用中 / 有改动 / 缺失`。
- 直接跳到某个状态（地址栏 hash）：
  - `index.html#delete=wt-panel` — 被会话占用
  - `index.html#delete=wt-copy` — 有未提交改动
  - `index.html#delete=wt-acp` — 干净空闲
  - `index.html#delete=wt-old` — 缺失，清理记录
  - `index.html#filter=dirty` — 只看有改动
  - `index.html#state=empty` — 这个工作区还没有工作树
  - `index.html#state=loading` — 读取中（点刷新可回到正常列表）
  - `index.html#state=error` — 读取失败（「重试」会回到正常列表）
  - `session.html` — 会话右侧「环境」摘要行

## 截图

- `shots/worktree-main.png` — 全局面板，第一行展开
- `shots/worktree-delete-blocked.png` — 被会话占用，不能删
- `shots/worktree-delete-dirty.png` — 有未提交改动，勾选确认后才能删
- `shots/worktree-delete-clean.png` — 干净空闲，确认删除
- `shots/worktree-delete-missing.png` — 目录已不存在，清理记录
- `shots/worktree-empty.png` — 这个工作区还没有工作树
- `shots/worktree-loading.png` — 读取中的骨架屏
- `shots/worktree-error.png` — 读取失败，带重试
- `shots/worktree-deleted-toast.png` — 删除成功后的通知卡片（标题 + 分支详情，可手动关闭），列表随之更新
- `shots/worktree-session-panel.png` — 会话右侧「环境」摘要行
- `shots/icon-worktree-sidebar.png` — 新「工作树」图标在侧栏里的实际尺寸
- `explorations/icon-candidates-dsh.png`、`explorations/icon-candidates-custom.png` — 图标候选比较

## 说明

- 设计稿：[docs/worktree-manager-ui.md](../../docs/worktree-manager-ui.md)
- 颜色、字号取自 DSH 现有 Web 主题（`packages/client/ui-theme` 的 light tokens 与系统字体栈），
  没有新造品牌资产；详见 `brand-spec.md`。
- 原型里的「删除」只删目录、保留分支与提交；「同时删除分支」不在首版 UI 里。
- 数据均为示意：`feat/worktree-panel` 等分支并不真实存在。
