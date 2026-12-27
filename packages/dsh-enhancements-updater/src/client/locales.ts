/** Localized copy for the minimal installation and update hub. */

/** Client locale namespace of this bundle. */
export const NS = 'dshEnhancementsHub'

/** One language's copy; untranslated locales fall back to English. */
export type Dictionary = Readonly<Record<string, string>>

const en: Dictionary = {
  heading: 'DSH Enhancements Updater',
  missingCount: '{count} not installed',
  updateCount: '{count} update(s) available',
  install: 'Install',
  installing: 'Installing…',
  updateTo: 'Update to {version}',
  updating: 'Updating…',
  dismiss: 'Dismiss',
  close: 'Close',
  actionFailed: 'Action failed: {reason}',
  actionApplied: 'Done.',
  actionRestart: 'Done. Restart DSH to apply it.',
  sidechatTitle: 'Side chat enhancements',
}

const zh: Dictionary = {
  heading: 'DSH 增强插件更新器',
  missingCount: '{count} 个尚未安装',
  updateCount: '{count} 个可更新',
  install: '安装',
  installing: '安装中…',
  updateTo: '更新到 {version}',
  updating: '更新中…',
  dismiss: '关闭',
  close: '关闭',
  actionFailed: '操作失败：{reason}',
  actionApplied: '已完成。',
  actionRestart: '已完成，重启 DSH 后生效。',
  sidechatTitle: '侧聊增强',
}

/** Dictionaries for every locale DSH registers. */
export const dictionaries: Readonly<Record<string, Dictionary>> = {
  zh,
  en,
  ja: en,
  es: en,
  fr: en,
  de: en,
  ru: en,
  pt: en,
}
