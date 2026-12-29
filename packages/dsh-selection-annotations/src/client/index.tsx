/** Browser entry: selection detection, the + overlay, and the annotation tray inside the composer. */

import type { ComponentType } from 'react'
import { ComposerTray } from './ComposerTray.tsx'
import { Overlay } from './Overlay.tsx'
import { SentAnnotations } from './SentAnnotations.tsx'
import { en, NS, REGISTERED_LOCALES, zh } from './locales.ts'
import { SENT_ANNOTATION_NODE_ID, serializeAnnotationBlock } from './model.ts'
import { revealAnnotation } from './reveal.ts'
import { sentAnnotationsRule } from './sent-rule.ts'
import { SelectionController } from './selection-controller.ts'
import { SessionSendGate } from './send-gate.ts'
import { STYLES } from './styles.ts'
import { AnnotationStore } from './store.ts'
import type { AnnotationActions } from './types.ts'

interface SlotsService {
  inject(slot: string, register: () => (() => void) | Iterable<() => void>): () => void
  register(options: Record<string, unknown>, component: ComponentType<any>): () => void
}

interface LocaleService {
  register(namespace: string, locale: string, dictionary: Record<string, string>): () => void
}

interface ScopedContext {
  get(name: string): unknown
}

interface SessionsService {
  scope(id: string): ScopedContext | undefined
}

interface ConversationSender {
  send(text: string): Promise<void>
}

interface ClientContext {
  readonly slots: SlotsService
  readonly locale: LocaleService
  effect(setup: () => void | (() => void), label?: string): () => void
  get(name: string): unknown
}

/** Client services that must exist for the plugin to mount. */
export const inject = ['slots', 'locale', 'sessions', 'uiConversation']

const STYLE_ATTR = 'data-dsh-sa-styles'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Mount the selection annotations plugin. */
export function apply(ctx: ClientContext): void {
  const store = new AnnotationStore()
  const controller = new SelectionController(store)
  const sendGate = new SessionSendGate()
  let revealSeq = 0

  const sendText = async (sessionId: string, text: string): Promise<void> => {
    const sessions = ctx.get('sessions') as SessionsService | undefined
    const scope = sessions?.scope?.(sessionId)
    const conversation = scope?.get('conversation') as Partial<ConversationSender> | undefined
    if (conversation === undefined || typeof conversation.send !== 'function') {
      throw new Error('The Session conversation service is unavailable.')
    }
    if (!sendGate.tryEnter(sessionId)) {
      throw new Error('A message from this Session is already being sent.')
    }
    try {
      await conversation.send(text)
    } finally {
      sendGate.leave(sessionId)
    }
  }

  const actions: AnnotationActions = {
    startFromPending: () => {
      revealSeq += 1
      return store.startFromPending()?.id ?? null
    },
    add: (sessionId, id, comment) => { store.addAnnotation(sessionId, id, comment) },
    save: (sessionId, id, comment) => { store.saveAnnotation(sessionId, id, comment) },
    setDraftComment: (sessionId, id, comment) => { store.setDraftComment(sessionId, id, comment) },
    stageForSend: (sessionId, id, comment) => store.stageForSend(sessionId, id, comment),
    cancel: (sessionId) => { store.cancelEditing(sessionId) },
    remove: (sessionId, id) => { store.removeAnnotation(sessionId, id) },
    edit: (sessionId, id) => {
      const annotation = store.getAnnotation(sessionId, id)
      if (annotation === undefined) return
      const token = ++revealSeq
      const open = (): void => {
        if (token !== revealSeq) return
        if (store.getAnnotation(sessionId, id) === undefined) return
        store.editAnnotation(sessionId, id)
      }
      void revealAnnotation(annotation, () => token === revealSeq).then(open, open)
    },
    openEditor: (sessionId, id) => {
      revealSeq += 1
      store.editAnnotation(sessionId, id)
    },
    sendAll: async (sessionId) => {
      const saved = store.getSaved(sessionId)
      if (saved.length === 0) return
      try {
        await sendText(sessionId, serializeAnnotationBlock(saved))
      } catch (error) {
        throw new Error(errorMessage(error))
      }
      store.removeAfterSend(sessionId, saved.map(item => item.id))
    },
    sendComposer: async (sessionId, text) => {
      try {
        await sendText(sessionId, text)
      } catch (error) {
        throw new Error(errorMessage(error))
      }
    },
  }

  ctx.effect(() => {
    const disposers: Array<() => void> = []
    for (const locale of REGISTERED_LOCALES) {
      disposers.push(ctx.locale.register(NS, locale, locale === 'zh' ? zh : en))
    }
    return () => { for (const dispose of disposers) dispose() }
  }, 'selection-annotations: locale copy')

  ctx.effect(() => {
    const style = document.createElement('style')
    style.setAttribute(STYLE_ATTR, '')
    style.textContent = STYLES
    document.head.appendChild(style)
    return () => { style.remove() }
  }, 'selection-annotations: styles')

  ctx.effect(() => controller.start(), 'selection-annotations: selection tracking')

  ctx.effect(() => {
    const uiConversation = ctx.get('uiConversation') as {
      readonly userText?: { register(rule: typeof sentAnnotationsRule): () => void }
    } | undefined
    if (uiConversation?.userText?.register === undefined) return
    return uiConversation.userText.register(sentAnnotationsRule)
  }, 'selection-annotations: sent annotation text rule')

  ctx.effect(() => ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
    name: 'conversation.user.text.node',
    key: SENT_ANNOTATION_NODE_ID,
    priority: 100,
  }, SentAnnotations)), 'selection-annotations: sent annotation cards')

  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay',
    id: 'monozx.selection-annotations.overlay',
    order: 60,
    locale: NS,
    inject: () => ({ store, actions }),
  }, Overlay)), 'selection-annotations: gutter overlay')

  ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name: 'conversation.input.overlay',
    id: 'monozx.selection-annotations.tray',
    order: 60,
    locale: NS,
    inject: () => ({ store, actions }),
  }, ComposerTray)), 'selection-annotations: composer tray')
}
