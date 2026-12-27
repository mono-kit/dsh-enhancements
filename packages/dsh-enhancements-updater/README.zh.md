# @monozx/dsh-enhancements-updater

一个面向已安装 DSH 插件的最小跨版本安装与更新入口。它读取 DSH 的 bundle
清单，检查所有已安装、位于 profile 且 DSH 报告为可从 registry 更新的插件；
不再提供完整管理页。

## 按插件类型处理

- **白名单内且尚未安装：** 按当前 DSH 版本对应的 `dsh-<major>.<minor>` npm
  dist-tag 提供“安装”。tag 先由 DSH 的 `inspect` 解析，再安装精确版本。
- **白名单内且已安装：** 向 DSH 查询新版本，仅当该包的
  `dsh-<major>.<minor>` tag 指向的版本同时被 DSH 报告为更新、稳定、未废弃且
  兼容时才提供更新。版本线 tag 可避免信任那些在 `engines.dsh` 生成前发布的
  历史版本。
- **不在白名单内但已安装：** 使用 DSH 通用的 `listVersions` 判断，提供最新的
  稳定、未废弃、兼容 bundle；该行以包名作为标题。
- **不在白名单且未安装，或安装方式没有 `update: 'registry'`：** 不处理；首次安装
  和本地/Git 安装仍由 DSH 原生 Plugins 页负责。

任何安装或更新都需要用户点击。启用、停用、卸载及其他插件管理仍由 DSH 自带的
Plugins 页负责。

操作显示在一张很小的 `shell.overlay` 卡片中，仅使用普通 React 和内联样式。它会为
同一 DSH 版本下的同一组可操作项记住关闭状态；出现新的可用更新或安装项时会重新
显示。如果缺少 overlay 插槽或 Plugin Manager 方法，hub 就不显示任何内容。

## 跨版本策略

hub 刻意不声明 `engines.dsh`：它的 `support.json` 设置
`dsh.runtimeProbed: true`，工作区的引擎生成器会移除 manifest 中任何
`engines.dsh` 字段。这样，已安装插件因 DSH 版本变化被跳过时，hub 仍可继续发现并
更新它们。它只使用 `shell.overlay`、`remote:pluginManager`、`listBundles`、
`inspect`、`listVersions`、`installBundle` 和 `updateBundle` 的一小部分公共 API；
这些能力缺失时就不渲染。如果 hub 自己也无法运行，DSH 原生 Plugins 页仍是最终
恢复入口。

白单位于 `src/client/hub.ts` 的 `MANAGED_PLUGINS`，负责选择本仓库的安装/版本线
策略，而不是限定检测范围。新增子仓库插件时，需要在这里加入包名、标题 key 和按
DSH 版本线展开的安装 spec，然后发布新的 hub 版本；其他已安装 registry 插件无需
加入白名单就会获得 DSH 通用更新。
