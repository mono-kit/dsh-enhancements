/** Locale namespace and UI copy for the selection annotations plugin. */

export const NS = 'selectionAnnotations'

/** English is the key source. */
export const en = {
  addComment: 'Add a comment',
  addCommentHint: 'Add a comment to the selected text',
  annotation: 'Annotation',
  commentLabel: 'Comment',
  placeholder: 'Add an optional comment…',
  save: 'Save',
  cancel: 'Cancel',
  deleteAnnotation: 'Delete annotation',
  addAnnotation: 'Add annotation',
  saveAnnotation: 'Save annotation',
  annotations: 'Annotations',
  tipAdd: 'Add',
  tipSend: 'Send',
  removeAnnotation: 'Remove annotation',
  sendFailed: 'Could not send.',
  sendInProgress: 'A message is already being sent. Please try again when it finishes.',
} as const

export type LocaleKey = keyof typeof en
export type Translate = (key: LocaleKey) => string

/** Simplified Chinese copy. */
export const zh: Record<LocaleKey, string> = {
  addComment: '添加评论',
  addCommentHint: '给选中的文字添加评论',
  annotation: '注解',
  commentLabel: '评论',
  placeholder: '加一条评论（可不填）…',
  save: '保存',
  cancel: '取消',
  deleteAnnotation: '删除注解',
  addAnnotation: '添加注解',
  saveAnnotation: '保存注解',
  annotations: '注解',
  tipAdd: '添加',
  tipSend: '发送',
  removeAnnotation: '移除注解',
  sendFailed: '发送失败。',
  sendInProgress: '正在发送上一条消息，请稍候再试。',
}

/** Locales registered with DSH's locale service. English is the fallback copy. */
export const REGISTERED_LOCALES = ['en', 'zh', 'ja', 'es', 'fr', 'de', 'ru', 'pt'] as const
