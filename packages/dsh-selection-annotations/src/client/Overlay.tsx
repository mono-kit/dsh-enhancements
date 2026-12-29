/** Frame-wide overlay for the pending + and floating editors; committed numbered badges are
 * portalled into a layer inside the transcript scroller so they scroll natively with the text. */

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { BadgeHoverCard } from './BadgeHoverCard.tsx'
import { activeComposerForSession, measureSourceMarker } from './dom.ts'
import { FloatingEditor } from './FloatingEditor.tsx'
import type { Translate } from './locales.ts'
import { findScrollableAncestor } from './reveal.ts'
import type { Annotation } from './store.ts'
import type { AnnotationInjected } from './types.ts'

type OverlayProps = AnnotationInjected & { readonly t: Translate }

interface BadgeLayer {
  readonly node: HTMLDivElement
  readonly previousPosition: string
  readonly changedPosition: boolean
}

function PlusIcon(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M8 3.2v9.6M3.2 8h9.6" />
    </svg>
  )
}

export function Overlay({ store, actions, t }: OverlayProps): ReactNode {
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion)
  const numberRefs = useRef(new Map<string, HTMLButtonElement>())
  const layersRef = useRef(new Map<HTMLElement, BadgeLayer>())
  const plusRef = useRef<HTMLButtonElement | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [, setLayerTick] = useState(0)
  const pending = store.getPending()
  const annotations = store.getAllAnnotations()
  const hovered = hoveredId === null ? undefined : annotations.find(item => item.id === hoveredId)

  const layerFor = (annotation: Annotation): BadgeLayer | undefined => {
    if (!annotation.source.isConnected) return undefined
    const scroller = findScrollableAncestor(annotation.source, false)
    return scroller === null ? undefined : layersRef.current.get(scroller)
  }

  const reposition = (): void => {
    for (const annotation of store.getAllAnnotations()) {
      const element = numberRefs.current.get(annotation.id)
      if (element === undefined) continue
      if (!annotation.source.isConnected) {
        element.style.display = 'none'
        continue
      }
      const scroller = findScrollableAncestor(annotation.source, false)
      const entry = scroller === null ? undefined : layersRef.current.get(scroller)
      if (scroller === null || entry === undefined) {
        element.style.display = 'none'
        continue
      }
      // A React re-render of the transcript may detach our external layer; reattach it.
      if (!entry.node.isConnected) scroller.appendChild(entry.node)
      const geometry = measureSourceMarker(annotation.range, annotation.source)
      if (geometry === null) {
        element.style.display = 'none'
        continue
      }
      const rect = scroller.getBoundingClientRect()
      // Coordinates relative to the scroller's padding box; native scrolling moves the layer.
      const x = geometry.badgeLeft - rect.left - scroller.clientLeft + scroller.scrollLeft
      const y = geometry.badgeTop - rect.top - scroller.clientTop + scroller.scrollTop
      element.style.display = ''
      element.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
    }
    const plus = plusRef.current
    const current = store.getPending()
    if (plus !== null && current !== null) {
      const geometry = measureSourceMarker(current.range, current.source)
      const visible = geometry !== null && geometry.markerTop > -24 && geometry.markerTop < window.innerHeight
      if (geometry === null || !visible) {
        plus.style.display = 'none'
      } else {
        plus.style.display = ''
        plus.style.left = `${Math.max(8, geometry.markerLeft)}px`
        plus.style.top = `${geometry.markerTop}px`
      }
    }
  }

  // Create/remove one zero-size badge layer per live transcript scroller. Badges inside it are
  // positioned in scroll-content coordinates, so the browser scrolls them together with the page.
  useLayoutEffect(() => {
    const active = new Set<HTMLElement>()
    for (const annotation of store.getAllAnnotations()) {
      if (!annotation.source.isConnected) continue
      const scroller = findScrollableAncestor(annotation.source, false)
      if (scroller !== null) active.add(scroller)
    }
    let changed = false
    for (const [scroller, entry] of [...layersRef.current]) {
      if (active.has(scroller) && scroller.isConnected) continue
      entry.node.remove()
      if (entry.changedPosition) {
        if (entry.previousPosition === '') scroller.style.removeProperty('position')
        else scroller.style.position = entry.previousPosition
      }
      layersRef.current.delete(scroller)
      changed = true
    }
    for (const scroller of active) {
      if (layersRef.current.has(scroller)) continue
      const previousPosition = scroller.style.position
      const changedPosition = window.getComputedStyle(scroller).position === 'static'
      if (changedPosition) scroller.style.position = 'relative'
      const node = document.createElement('div')
      node.className = 'dsh-sa-layer'
      node.setAttribute('data-dsh-sa-layer', '')
      scroller.appendChild(node)
      layersRef.current.set(scroller, { node, previousPosition, changedPosition })
      changed = true
    }
    reposition()
    if (changed) setLayerTick(tick => tick + 1)
  })

  useEffect(() => () => {
    for (const [scroller, entry] of layersRef.current) {
      entry.node.remove()
      if (entry.changedPosition) {
        if (entry.previousPosition === '') scroller.style.removeProperty('position')
        else scroller.style.position = entry.previousPosition
      }
    }
    layersRef.current.clear()
  }, [])

  const active = annotations.length > 0 || pending !== null
  useEffect(() => {
    if (!active) return
    let frame = window.requestAnimationFrame(function tick() {
      // This pass only follows layout changes/re-attachments; scrolling itself is native now.
      reposition()
      frame = window.requestAnimationFrame(tick)
    })
    return () => { window.cancelAnimationFrame(frame) }
  }, [active])

  useEffect(() => {
    const onResize = (): void => { reposition() }
    window.addEventListener('resize', onResize)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize)
    observer?.observe(document.body)
    return () => {
      window.removeEventListener('resize', onResize)
      observer?.disconnect()
    }
  }, [])

  const grouped = new Map<HTMLDivElement, Annotation[]>()
  for (const annotation of annotations) {
    const entry = layerFor(annotation)
    if (entry === undefined) continue
    const list = grouped.get(entry.node)
    if (list === undefined) grouped.set(entry.node, [annotation])
    else list.push(annotation)
  }

  const editors: ReactNode[] = []
  for (const annotation of store.getEditingAnnotations()) {
    // Keep editing usable after transcript DOM replacement, but only while this Session owns a
    // visible composer. A hidden/inactive Session must not paint its editor over the active one.
    if (measureSourceMarker(annotation.range, annotation.source) === null
      && activeComposerForSession(annotation.sessionId) === null) continue
    editors.push(
      <FloatingEditor
        key={`editor-${annotation.id}`}
        annotation={annotation}
        sessionId={annotation.sessionId}
        actions={actions}
        t={t}
      />,
    )
  }

  const pendingGeometry = pending === null ? null : measureSourceMarker(pending.range, pending.source)
  if (annotations.length === 0 && pendingGeometry === null && editors.length === 0) return null

  return (
    <div className="dsh-sa-overlay-root">
      {[...grouped.entries()].map(([layer, items]) => createPortal(
        <>
          {items.map(annotation => (
            <button
              type="button"
              key={`number-${annotation.id}`}
              ref={(element) => {
                if (element === null) numberRefs.current.delete(annotation.id)
                else numberRefs.current.set(annotation.id, element)
              }}
              className="dsh-sa-number"
              data-dsh-sa-number={annotation.id}
              aria-label={`${t('annotation')} ${annotation.num}`}
              onMouseDown={(event) => { event.preventDefault() }}
              onMouseEnter={() => { setHoveredId(annotation.id) }}
              onMouseLeave={() => { setHoveredId(current => current === annotation.id ? null : current) }}
              onFocus={() => { setHoveredId(annotation.id) }}
              onBlur={() => { setHoveredId(current => current === annotation.id ? null : current) }}
              onClick={() => {
                setHoveredId(null)
                actions.openEditor(annotation.sessionId, annotation.id)
              }}
            >
              {annotation.num}
            </button>
          ))}
        </>,
        layer,
        `badges-${items.map(item => item.id).join('-')}`,
      ))}
      {hovered !== undefined && <BadgeHoverCard annotation={hovered} t={t} />}
      {editors}
      {pending !== null && pendingGeometry !== null && (
        <button
          ref={plusRef}
          type="button"
          className="dsh-sa-plus"
          data-dsh-sa-plus="true"
          aria-label={t('addCommentHint')}
          title={t('addComment')}
          style={{ left: Math.max(8, pendingGeometry.markerLeft), top: pendingGeometry.markerTop }}
          onMouseDown={(event) => { event.preventDefault() }}
          onClick={() => {
            actions.startFromPending()
            document.getSelection()?.removeAllRanges()
          }}
        >
          <PlusIcon />
        </button>
      )}
    </div>
  )
}
