# @monozx/dsh-enhancements-updater

一个面向本仓库白名单 DSH bundle 的最小跨版本安装与更新入口。当前白名单只包含
`@monozx/dsh-sidechat-enhancements`。

它不会扫描所有已安装插件，也不再提供完整管理页。它只读取 DSH 的 Plugin Manager
Remote，并只处理预配置白名单中的包：

- **尚未安装：** 按当前 DSH 版本对应的 `dsh-<major>.<minor>` npm dist-tag 提供“安装”；
- **已安装且可更新：** 向 DSH 查询新版本，并为当前 DSH 接受的最新稳定、未废弃的
  `engines.dsh` 兼容发布提供“更新到 x.y.z”；
- **已是最新，或不在白名单：** 不执行任何操作。

任何安装或更新都需要用户点击。启用、停用、卸载及其他插件管理仍由 DSH 自带的
Plugins 页负责。

操作显示在一张很小的 `shell.overlay` 卡片中，仅使用普通 React 和内联样式。它会为
同一 DSH 版本下的同一组可操作项记住关闭状态；出现新的可用更新或安装项时会重新
显示。如果缺少 overlay 插槽或 Plugin Manager 方法，hub 就不显示任何内容。

## 跨版本策略

hub 刻意不声明 `engines.dsh`：它的 `support.json` 设置
`dsh.runtimeProbed: true`，工作区的引擎生成器会移除 manifest 中任何
`engines.dsh` 字段。这样，子插件因 DSH 版本变化被跳过时，hub 仍可继续发现并更新它。
它只使用 `shell.overlay`、`remote:pluginManager`、`listBundles`、`listVersions`、
`installBundle` 和 `updateBundle` 的一小部分公共 API；这些能力缺失时就不渲染。
如果 hub 自己也无法运行，DSH 原生 Plugins 页仍是最终恢复入口。

白单位于 `src/client/hub.ts` 的 `MANAGED_PLUGINS`。新增子仓库插件时，需要在这里
加入包名、标题 key 和按 DSH 版本线展开的安装 spec，然后发布新的 hub 版本；运行时
不会发现任意已安装插件。
