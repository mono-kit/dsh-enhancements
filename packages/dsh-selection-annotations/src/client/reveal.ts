/** Scroll the transcript to an annotation's numbered badge before opening its floating editor. */

import { measureSourceMarker } from './dom.ts'
import type { Annotation } from './store.ts'

/** Nearest scrolling transcript ancestor (the container badges attach to for native scroll tracking). */
export function findScrollableAncestor(element: HTMLElement, requireOverflow = true): HTMLElement | null {
  let node = element.parentElement
  while (node !== null && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node)
    if ((style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflowY === 'overlay')
      && node.clientHeight > 0 && node.clientWidth > 0
      && (!requireOverflow || node.scrollHeight > node.clientHeight + 1)) return node
    node = node.parentElement
  }
  return null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => {
    window.requestAnimationFrame(() => { window.requestAnimationFrame(() => resolve()) })
  })
}

/**
 * Scroll so the annotation's end badge sits near the middle of the visible transcript viewport.
 * This is deliberately instant and deterministic: smooth scrolling could be interrupted by DSH's
 * own scroll/follow handling, and awaiting `scrollend` could then open the pill at a stale position.
 * Coordinates are recalculated and corrected after layout in the next frame before opening.
 */
export function revealAnnotation(annotation: Annotation, isCurrent: () => boolean = () => true): Promise<void> {
  if (!isCurrent()) return Promise.resolve()
  const badgeTop = (): number | null => measureSourceMarker(annotation.range, annotation.source)?.badgeTop ?? null
  const scroller = findScrollableAncestor(annotation.source)
  let initialTop = badgeTop()
  if (initialTop === null) return Promise.resolve()

  const scrollTarget = (currentBadgeTop: number): number => {
    if (scroller !== null) {
      const rect = scroller.getBoundingClientRect()
      const top = Math.max(rect.top, 0)
      const bottom = Math.min(rect.bottom, window.innerHeight)
      const usable = Math.max(bottom - top, 120)
      const desiredY = top + Math.min(Math.max(usable * 0.4, 72), Math.max(72, usable - 96))
      return clamp(scroller.scrollTop + currentBadgeTop - desiredY, 0, scroller.scrollHeight - scroller.clientHeight)
    }
    const desiredY = Math.min(Math.max(window.innerHeight * 0.4, 72), Math.max(72, window.innerHeight - 160))
    return Math.max(0, window.scrollY + currentBadgeTop - desiredY)
  }

  const applyScroll = (): void => {
    if (!isCurrent()) return
    initialTop = badgeTop()
    if (initialTop === null) return
    const target = scrollTarget(initialTop)
    if (scroller !== null) scroller.scrollTo({ top: target, behavior: 'instant' })
    else window.scrollTo({ top: target, behavior: 'instant' })
  }

  const firstTarget = scrollTarget(initialTop)
  if (scroller !== null) {
    if (Math.abs(scroller.scrollTop - firstTarget) < 1) return Promise.resolve()
    scroller.scrollTo({ top: firstTarget, behavior: 'instant' })
  } else {
    if (Math.abs(window.scrollY - firstTarget) < 1) return Promise.resolve()
    window.scrollTo({ top: firstTarget, behavior: 'instant' })
  }

  // Wait for layout, then correct once (composer growth or scroll anchoring can shift content).
  return nextFrame().then(() => {
    if (!isCurrent()) return
    const afterLayout = badgeTop()
    if (afterLayout !== null && Math.abs(scrollTarget(afterLayout) - (scroller !== null ? scroller.scrollTop : window.scrollY)) >= 1) {
      applyScroll()
      return nextFrame()
    }
    return undefined
  })
}
