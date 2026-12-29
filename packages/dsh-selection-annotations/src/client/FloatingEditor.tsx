/** Codex-style comment pill: floats above the selected text while a comment is being written. */

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { measureSourceMarker } from './dom.ts'
import type { Translate } from './locales.ts'
import type { Annotation } from './store.ts'
import type { AnnotationActions } from './types.ts'

interface FloatingEditorProps {
  readonly annotation: Annotation
  readonly sessionId: string
  readonly actions: AnnotationActions
  readonly t: Translate
}

function ArrowGlyph(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 13V3.4M3.9 7.3 8 3.2l4.1 4.1" />
    </svg>
  )
}

function TrashGlyph(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.8 4.4h10.4M6.2 4.4V2.9h3.6v1.5M4.1 4.4l.6 8.3c.1.4.4.6.8.6h5c.4 0 .7-.2.8-.6l.6-8.3M6.7 6.9v3.9M9.3 6.9v3.9" />
    </svg>
  )
}

function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/u.test(navigator.platform)
}

function focusActiveComposer(): void {
  for (const element of document.querySelectorAll('[data-composer-card] [data-composer-input="true"]')) {
    if (!(element instanceof HTMLElement)) continue
    const rect = element.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) continue
    element.focus({ preventScroll: true })
    return
  }
}

/** Editor mounted for the currently edited annotation; local comment is discarded on cancel. */
export function FloatingEditor({ annotation, sessionId, actions, t }: FloatingEditorProps): ReactNode {
  const [comment, setComment] = useState(annotation.comment)
  const [busy, setBusy] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const [tipPosition, setTipPosition] = useState<{ readonly left: number; readonly top: number } | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const sendRef = useRef<HTMLButtonElement | null>(null)
  const tipRef = useRef<HTMLDivElement | null>(null)
  const isNew = annotation.kind === 'new'
  const isSavedEdit = !isNew
  const liveRef = useRef({ comment, busy })
  liveRef.current = { comment, busy }

  const position = (): void => {
    const root = rootRef.current
    if (root === null) return
    const geometry = measureSourceMarker(annotation.range, annotation.source)
    if (geometry === null) return
    let left = Number.POSITIVE_INFINITY
    let right = Number.NEGATIVE_INFINITY
    let top = Number.POSITIVE_INFINITY
    let bottom = Number.NEGATIVE_INFINITY
    for (const rect of geometry.textRects) {
      left = Math.min(left, rect.left)
      right = Math.max(right, rect.right)
      top = Math.min(top, rect.top)
      bottom = Math.max(bottom, rect.bottom)
    }
    const width = root.offsetWidth
    const height = root.offsetHeight
    const margin = 12
    const anchoredLeft = (left + right) / 2 - width / 2
    const clampedLeft = Math.min(Math.max(margin, anchoredLeft), Math.max(margin, window.innerWidth - width - margin))
    // Prefer above the selection; flip below only when there is no room above.
    let nextTop = top - height - 10
    if (nextTop < 8) nextTop = bottom + 10
    if (nextTop + height > window.innerHeight - 8) nextTop = Math.max(8, window.innerHeight - height - 8)
    root.style.left = `${Math.round(clampedLeft)}px`
    root.style.top = `${Math.round(nextTop)}px`
  }

  useLayoutEffect(() => {
    const input = inputRef.current
    if (input === null) return
    input.style.height = 'auto'
    input.style.height = `${Math.min(Math.max(input.scrollHeight, isSavedEdit ? 38 : 26), isSavedEdit ? 120 : 96)}px`
  }, [comment, isSavedEdit])

  // Runs after the auto-grow effect above, so the popup measures its final height.
  useLayoutEffect(() => { position() })

  useEffect(() => {
    const input = inputRef.current
    if (input === null) return
    input.focus({ preventScroll: true })
    const end = input.value.length
    input.setSelectionRange(end, end)
  }, [])

  useEffect(() => {
    let frame: number | null = null
    const schedule = (): void => {
      if (frame !== null) return
      frame = window.requestAnimationFrame(() => {
        frame = null
        position()
      })
    }
    // Re-measure over the next two frames too: reveal scrolling and composer layout can finish
    // just after mount, and the first measurement would otherwise leave the pill at a stale spot.
    let settle = 0
    let settleFrame = 0
    const settlePosition = (): void => {
      position()
      settle += 1
      if (settle < 2) settleFrame = window.requestAnimationFrame(settlePosition)
    }
    settleFrame = window.requestAnimationFrame(settlePosition)
    const root = rootRef.current
    const observer = root !== null && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { position() }) : null
    if (root !== null) observer?.observe(root)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      observer?.disconnect()
      window.cancelAnimationFrame(settleFrame)
      if (frame !== null) window.cancelAnimationFrame(frame)
    }
  }, [])

  // Clicking anywhere outside the pill hides it. Empty new annotations are discarded; written
  // comments (new or edited) are committed so an outside click never loses the user's text.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      const root = rootRef.current
      if (root === null || root.contains(target)) return
      if (target instanceof Element && target.closest(`[data-dsh-sa-number="${CSS.escape(annotation.id)}"]`) !== null) return
      if (liveRef.current.busy) return
      const value = liveRef.current.comment
      if (annotation.kind === 'new') {
        // The block was generated in the composer as soon as + was pressed; clicking elsewhere
        // just saves the optional comment (even when empty) and closes the editor.
        actions.add(sessionId, annotation.id, value)
      } else {
        actions.save(sessionId, annotation.id, value)
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => { document.removeEventListener('pointerdown', onPointerDown, true) }
  }, [annotation.id, annotation.kind, actions, sessionId])

  // The shortcut popup is portalled so the transcript cannot paint over it.
  useLayoutEffect(() => {
    if (!tipOpen) {
      setTipPosition(null)
      return
    }
    const send = sendRef.current
    const tip = tipRef.current
    if (send === null || tip === null) return
    const rect = send.getBoundingClientRect()
    const width = tip.offsetWidth
    const height = tip.offsetHeight
    const left = Math.min(Math.max(8, rect.right - width + 4), Math.max(8, window.innerWidth - width - 8))
    let top = rect.top - height - 10
    if (top < 8) top = rect.bottom + 10
    setTipPosition({ left: Math.round(left), top: Math.round(top) })
  }, [tipOpen, annotation.id, annotation.kind])

  const commit = (): void => {
    if (annotation.kind === 'new') actions.add(sessionId, annotation.id, comment)
    else actions.save(sessionId, annotation.id, comment)
  }

  const commitAndFocusComposer = (): void => {
    if (busy) return
    commit()
    focusActiveComposer()
  }

  const sendNow = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    commit()
    try {
      await actions.sendAll(sessionId)
    } catch {
      // The annotations stay staged; the user can reopen the card or retry the native send.
      setBusy(false)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      event.stopPropagation()
      void sendNow()
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.stopPropagation()
      commitAndFocusComposer()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (!busy) {
        // Esc discards uncommitted comment text but keeps the already-generated annotation block.
        if (annotation.kind === 'new') actions.add(sessionId, annotation.id, annotation.comment)
        else actions.cancel(sessionId)
      }
    }
  }

  const modifier = isMacPlatform() ? '⌘' : 'Ctrl '
  const tipId = `dsh-sa-tip-${annotation.id}`

  return (
    <>
      <section
        ref={rootRef}
        className={`dsh-sa-editor dsh-sa-float${isSavedEdit ? ' dsh-sa-float--edit' : ''}`}
        data-dsh-sa-float="true"
        aria-label={`${t('annotation')} ${annotation.num}`}
      >
        <textarea
          ref={inputRef}
          className="dsh-sa-editor__input"
          rows={1}
          value={comment}
          placeholder={t('placeholder')}
          aria-label={`${t('commentLabel')} ${annotation.num}`}
          readOnly={busy}
          spellCheck={false}
          onChange={(event) => { setComment(event.target.value) }}
          onKeyDown={onKeyDown}
        />
        {isSavedEdit ? (
          <div className="dsh-sa-editor__bar">
            <button
              type="button"
              className="dsh-sa-icon-btn dsh-sa-icon-btn--danger"
              aria-label={t('deleteAnnotation')}
              title={t('deleteAnnotation')}
              disabled={busy}
              onClick={() => { actions.remove(sessionId, annotation.id) }}
            >
              <TrashGlyph />
            </button>
            <span className="dsh-sa-spacer" />
            <button
              type="button"
              className="dsh-sa-btn dsh-sa-btn--quiet"
              disabled={busy}
              onClick={() => { actions.cancel(sessionId) }}
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              className="dsh-sa-btn dsh-sa-btn--primary"
              disabled={busy}
              onClick={commitAndFocusComposer}
            >
              {t('save')}
            </button>
          </div>
        ) : (
          <div
            className="dsh-sa-editor__send-wrap"
            onMouseEnter={() => { setTipOpen(true) }}
            onMouseLeave={() => { setTipOpen(false) }}
            onFocus={() => { setTipOpen(true) }}
            onBlur={() => { setTipOpen(false) }}
          >
            <button
              ref={sendRef}
              type="button"
              className="dsh-sa-send"
              aria-label={t('addAnnotation')}
              aria-describedby={tipOpen ? tipId : undefined}
              disabled={busy}
              onClick={commitAndFocusComposer}
            >
              <ArrowGlyph />
            </button>
          </div>
        )}
      </section>
      {tipOpen && createPortal(
        <div
          ref={tipRef}
          className="dsh-sa-tip"
          role="tooltip"
          id={tipId}
          style={{
            left: tipPosition?.left ?? 0,
            top: tipPosition?.top ?? 0,
            visibility: tipPosition === null ? 'hidden' : 'visible',
          }}
        >
          <span className="dsh-sa-tip__row">
            <span>{isNew ? t('tipAdd') : t('save')}</span>
            <kbd className="dsh-sa-kbd">Enter</kbd>
          </span>
          <span className="dsh-sa-tip__row">
            <span>{t('tipSend')}</span>
            <kbd className="dsh-sa-kbd">{modifier}Enter</kbd>
          </span>
        </div>,
        document.body,
      )}
    </>
  )
}
