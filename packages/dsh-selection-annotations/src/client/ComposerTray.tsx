/** Saved annotation cards at the top of the DSH composer card, plus the native-send bridge. */

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { composeComposerMessage, excerpt } from './model.ts'
import type { Translate } from './locales.ts'
import { shouldUseNativeSubmit } from './send-policy.ts'
import type { AnnotationActions, AnnotationInjected, ComposerInputActions } from './types.ts'

interface InputSnapshot {
  readonly draft: string
  readonly phase: 'plain' | 'adjudicating' | 'claimed' | 'submitting' | 'sending'
  readonly occurrences: readonly unknown[]
  readonly attachmentIds?: readonly unknown[]
}

type UseInput = <T>(selector: (state: InputSnapshot) => T) => T

type ComposerTrayProps = AnnotationInjected & {
  readonly sessionId: string
  readonly t: Translate
  readonly inputActions?: ComposerInputActions
  readonly useInput?: UseInput
}

const EMPTY_INPUT: InputSnapshot = { draft: '', phase: 'plain', occurrences: [], attachmentIds: [] }
const fallbackUseInput: UseInput = selector => selector(EMPTY_INPUT)

function BubbleGlyph(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.6 3.4h10.8v7.1c0 .9-.7 1.6-1.6 1.6H6.7l-2.8 1.9v-1.9H2.6z" />
      <path d="M5 6h6M5 8.4h3.8" />
    </svg>
  )
}

function RemoveGlyph(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  )
}

function hasOpenPopupMenu(): boolean {
  for (const element of document.querySelectorAll('[role="option"], [role="listbox"], [role="menu"]')) {
    if (!(element instanceof HTMLElement)) continue
    const rect = element.getBoundingClientRect()
    const style = window.getComputedStyle(element)
    if (rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none') return true
  }
  return false
}

interface PendingComposerSend {
  readonly ids: readonly string[]
  readonly originalDraft: string
  readonly augmentedDraft: string
  sawBusy: boolean
  timer: number
}

/** Only committed annotations live here. New comments are written in the floating editor by the selection. */
export function ComposerTray({ sessionId, store, actions, t, inputActions, useInput }: ComposerTrayProps): ReactNode {
  const useInputSafe = useInput ?? fallbackUseInput
  const draft = useInputSafe(state => state.draft)
  const phase = useInputSafe(state => state.phase)
  const occurrences = useInputSafe(state => state.occurrences)
  const attachments = useInputSafe(state => state.attachmentIds?.length ?? 0)

  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion)
  const editing = store.getEditing(sessionId)
  // A freshly selected annotation is generated in the composer immediately, even before the
  // optional comment is written, so include the annotation currently being edited in the tray.
  const displayed = [...store.getAnnotations(sessionId)]
    .filter(annotation => annotation.kind === 'saved' || annotation.id === editing?.id)
    .sort((a, b) => a.num - b.num)
  const hasAny = displayed.length > 0
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const pendingRef = useRef<PendingComposerSend | null>(null)
  const sendingRef = useRef(false)
  const liveRef = useRef({ draft, phase, occurrences, attachments })
  liveRef.current = { draft, phase, occurrences, attachments }

  useEffect(() => {
    setError(null)
  }, [sessionId])

  // The overlay anchor has zero height. Reserve real space inside the composer card for the saved cards.
  useLayoutEffect(() => {
    if (!hasAny) return
    const root = rootRef.current
    const card = root?.closest('[data-composer-card]')
    if (root === null || !(card instanceof HTMLElement)) return
    const previousInline = card.style.paddingTop
    const base = Number.parseFloat(window.getComputedStyle(card).paddingTop) || 0
    const apply = (): void => {
      const height = root.getBoundingClientRect().height
      card.style.paddingTop = `${base + height + 8}px`
      card.setAttribute('data-dsh-sa-host', '')
    }
    apply()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply)
    observer?.observe(root)
    return () => {
      observer?.disconnect()
      if (previousInline === '') card.style.removeProperty('padding-top')
      else card.style.paddingTop = previousInline
      card.removeAttribute('data-dsh-sa-host')
    }
  }, [hasAny, sessionId])

  // With annotations but no typed prompt the native send arrow would stay disabled. Mark the card
  // so it looks active; the click is forwarded to the public submit action below.
  useEffect(() => {
    const card = rootRef.current?.closest('[data-composer-card]')
    if (!(card instanceof HTMLElement)) return
    const emptyDraft = draft.replace(/\u200b/gu, '').trim() === ''
    const canSendAnnotationsOnly = hasAny && phase === 'plain' && occurrences.length === 0 && attachments === 0
      && emptyDraft && !draft.trimStart().startsWith('/')
    if (canSendAnnotationsOnly) card.setAttribute('data-dsh-sa-empty-send', '')
    else card.removeAttribute('data-dsh-sa-empty-send')
    return () => { card.removeAttribute('data-dsh-sa-empty-send') }
  }, [hasAny, phase, draft, occurrences.length, attachments, sessionId])

  const clearPending = (): PendingComposerSend | null => {
    const pending = pendingRef.current
    if (pending === null) return null
    pendingRef.current = null
    window.clearTimeout(pending.timer)
    return pending
  }

  const finishPending = (success: boolean): void => {
    const pending = clearPending()
    if (pending === null) return
    rootRef.current?.closest('[data-composer-card]')?.removeAttribute('data-dsh-sa-injecting')
    if (success) {
      store.removeAfterSend(sessionId, pending.ids)
    } else if (inputActions !== undefined && liveRef.current.draft === pending.augmentedDraft) {
      inputActions.setDraft(pending.originalDraft)
    }
  }

  const prepareNativeSend = (): boolean => {
    if (inputActions === undefined || pendingRef.current !== null) return false
    const before = liveRef.current
    if (before.phase !== 'plain' || before.occurrences.length > 0) return false
    if (before.draft.trimStart().startsWith('/')) return false
    const ready = store.getSaved(sessionId)
    if (ready.length === 0) return false
    const originalDraft = before.draft
    const augmentedDraft = composeComposerMessage(originalDraft, ready)
    const pending: PendingComposerSend = {
      ids: ready.map(item => item.id),
      originalDraft,
      augmentedDraft,
      sawBusy: false,
      timer: 0,
    }
    pendingRef.current = pending
    rootRef.current?.closest('[data-composer-card]')?.setAttribute('data-dsh-sa-injecting', '')
    inputActions.setDraft(augmentedDraft)
    pending.timer = window.setTimeout(() => {
      if (pendingRef.current !== pending) return
      const latest = liveRef.current
      if (latest.phase !== 'plain') return
      if (latest.draft === '') finishPending(true)
      else if (latest.draft === pending.augmentedDraft) finishPending(false)
    }, 400)
    return true
  }

  const prepareRef = useRef(prepareNativeSend)
  prepareRef.current = prepareNativeSend

  // Plain-text prompts never put the structured block into the visible composer. The composed
  // message goes straight through the Session conversation scope; the editor is cleared first,
  // so there is no transient JSON flash. Attachments keep the native path below (masked while the
  // engine holds the composed draft).
  const submitWithAnnotations = (): boolean => {
    if (inputActions === undefined) return false
    const before = liveRef.current
    const ready = store.getSaved(sessionId)
    if (ready.length === 0) return false
    if (before.phase !== 'plain' || before.occurrences.length > 0) return false
    if (before.draft.trimStart().startsWith('/')) return false
    if (sendingRef.current) {
      setError(t('sendInProgress'))
      return true
    }
    sendingRef.current = true
    setError(null)
    const originalDraft = before.draft
    const ids = ready.map(item => item.id)
    const message = composeComposerMessage(originalDraft, ready)
    inputActions.setDraft('')
    void actions.sendComposer(sessionId, message).then(() => {
      store.removeAfterSend(sessionId, ids)
    }, (caught: unknown) => {
      if (inputActions !== undefined && (liveRef.current.draft === '' || liveRef.current.draft === originalDraft)) {
        inputActions.setDraft(originalDraft)
      }
      setError(`${t('sendFailed')} ${caught instanceof Error ? caught.message : String(caught)}`)
    }).finally(() => {
      sendingRef.current = false
      setError(current => current === t('sendInProgress') ? null : current)
    })
    return true
  }
  const submitRef = useRef(submitWithAnnotations)
  submitRef.current = submitWithAnnotations

  // Cmd/Ctrl+Enter in the composer is annotation-only: send the staged annotations through the
  // conversation scope and leave the typed prompt, attachments and draft completely untouched.
  const sendAnnotationsOnly = (): boolean => {
    const ready = store.getSaved(sessionId)
    if (ready.length === 0) return false
    if (sendingRef.current) {
      setError(t('sendInProgress'))
      return true
    }
    sendingRef.current = true
    setError(null)
    void actions.sendAll(sessionId).catch((caught: unknown) => {
      setError(`${t('sendFailed')} ${caught instanceof Error ? caught.message : String(caught)}`)
    }).finally(() => {
      sendingRef.current = false
      setError(current => current === t('sendInProgress') ? null : current)
    })
    return true
  }
  const sendOnlyRef = useRef(sendAnnotationsOnly)
  sendOnlyRef.current = sendAnnotationsOnly

  // Native composer submit carries annotations by adding them to the plain-text draft at the last moment.
  useEffect(() => {
    if (inputActions === undefined) return
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.repeat) return
      if (event.isComposing || event.keyCode === 229 || (event.ctrlKey && event.metaKey)) return
      const root = rootRef.current
      const target = event.target
      if (root === null || !(target instanceof Element)) return
      const card = root.closest('[data-composer-card]')
      if (!(card instanceof HTMLElement) || !card.contains(target) || target.closest('.dsh-sa-tray') !== null) return
      if (target.closest('[data-composer-input="true"]') === null) return
      if (card.querySelector('[data-composer-quote]') !== null || hasOpenPopupMenu()) return
      if (event.ctrlKey || event.metaKey) {
        if (sendOnlyRef.current()) {
          event.preventDefault()
          event.stopImmediatePropagation()
        }
        return
      }
      const state = liveRef.current
      if (state.attachments === 0) {
        const primary = card.querySelector('button[aria-busy]:not([aria-haspopup])')
        if (state.phase === 'plain' && state.occurrences.length === 0
          && shouldUseNativeSubmit(state.draft, primary?.getAttribute('aria-label') ?? null)) {
          prepareRef.current()
          return
        }
        if (submitRef.current()) {
          event.preventDefault()
          event.stopImmediatePropagation()
        }
        return
      }
      prepareRef.current()
    }
    const onClick = (event: MouseEvent): void => {
      const root = rootRef.current
      const target = event.target
      if (root === null || !(target instanceof Element)) return
      const card = root.closest('[data-composer-card]')
      if (!(card instanceof HTMLElement) || !card.contains(target) || target.closest('.dsh-sa-tray') !== null) return
      // The native arrow is still disabled for an empty draft. Its click lands on the surrounding
      // card (the arrow is pointer-events:none in this state), so send through the public action.
      const primary = card.querySelector('button[aria-busy]:not([aria-haspopup])')
      if (primary instanceof HTMLButtonElement && primary.disabled && card.hasAttribute('data-dsh-sa-empty-send')) {
        const rect = primary.getBoundingClientRect()
        const insideArrow = event.clientX >= rect.left && event.clientX <= rect.right
          && event.clientY >= rect.top && event.clientY <= rect.bottom
        if (insideArrow && submitRef.current()) {
          event.preventDefault()
          event.stopImmediatePropagation()
        }
        return
      }
      const button = target.closest('button')
      if (!(button instanceof HTMLButtonElement) || !card.contains(button)) return
      // The native submit button publishes aria-busy and is not a popup trigger.
      if (!button.hasAttribute('aria-busy') || button.hasAttribute('aria-haspopup') || button.disabled) return
      const editor = card.querySelector('[data-composer-input="true"]')
      if (editor !== null && editor.querySelector('[data-composer-quote]') !== null) return
      const state = liveRef.current
      if (state.phase !== 'plain' || state.occurrences.length > 0 || hasOpenPopupMenu()) return
      if (state.attachments === 0) {
        if (state.draft.trim() === '') return
        if (shouldUseNativeSubmit(state.draft, button.getAttribute('aria-label'))) {
          prepareRef.current()
          return
        }
        if (submitRef.current()) {
          event.preventDefault()
          event.stopImmediatePropagation()
        }
        return
      }
      // Attachment drafts (including an attachment-only message with an empty prompt) must use
      // the native input machine; it is the only public path that serializes the attachments.
      prepareRef.current()
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('click', onClick, true)
      const pending = pendingRef.current
      if (pending !== null) {
        window.clearTimeout(pending.timer)
        pendingRef.current = null
        const latest = liveRef.current
        if (latest.phase === 'plain' && latest.draft === pending.augmentedDraft) inputActions.setDraft(pending.originalDraft)
        rootRef.current?.closest('[data-composer-card]')?.removeAttribute('data-dsh-sa-injecting')
      }
    }
  }, [sessionId, inputActions, store, actions])

  // A successful native send clears the draft; a failed one restores it, so strip our block again.
  useEffect(() => {
    const pending = pendingRef.current
    if (pending === null) return
    if (phase !== 'plain') {
      pending.sawBusy = true
      return
    }
    if (!pending.sawBusy) return
    finishPending(draft === '')
  }, [phase, draft])

  if (!hasAny) return null

  return (
    <div ref={rootRef} className="dsh-sa-tray" data-dsh-sa-tray="" aria-label={t('annotations')}>
      <div className="dsh-sa-tray__list">
        {displayed.map(annotation => (
          <div key={annotation.id} className="dsh-sa-pill" data-dsh-sa-card={annotation.id}>
            <button
              type="button"
              className="dsh-sa-pill__main"
              aria-label={`${t('annotation')} ${annotation.num}: ${annotation.comment || annotation.quote}`}
              title={annotation.comment ? `${annotation.quote}\n\n${annotation.comment}` : annotation.quote}
              onClick={() => { actions.edit(sessionId, annotation.id) }}
            >
              <span className="dsh-sa-pill__meta">
                <span className="dsh-sa-pill__icon"><BubbleGlyph /></span>
                <span className="dsh-sa-pill__num">{annotation.num}</span>
              </span>
              <span className="dsh-sa-pill__text">
                {annotation.comment !== '' ? excerpt(annotation.comment, 40) : `“${excerpt(annotation.quote, 36)}”`}
              </span>
            </button>
            <button
              type="button"
              className="dsh-sa-pill__remove"
              aria-label={`${t('removeAnnotation')} ${annotation.num}`}
              title={t('removeAnnotation')}
              onClick={() => { actions.remove(sessionId, annotation.id) }}
            >
              <RemoveGlyph />
            </button>
          </div>
        ))}
      </div>
      {error !== null && (
        <p className="dsh-sa-tray__error" role="alert">{error}</p>
      )}
    </div>
  )
}
