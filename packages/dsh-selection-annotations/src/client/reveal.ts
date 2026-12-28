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

/** Resolve once the smooth scroll has stopped moving (or after a bounded fallback). */
function waitForScrollEnd(getTop: () => number, timeoutMs = 900): Promise<void> {
  return new Promise(resolve => {
    let done = false
    let last = getTop()
    let stable = 0
    let started = false
    let frame = 0
    let timer = 0
    const finish = (): void => {
      if (done) return
      done = true
      window.removeEventListener('scrollend', onEnd, true)
      window.clearTimeout(timer)
      window.cancelAnimationFrame(frame)
      resolve()
    }
    const onEnd = (): void => { finish() }
    window.addEventListener('scrollend', onEnd, true)
    timer = window.setTimeout(finish, timeoutMs)
    const tick = (): void => {
      if (done) return
      const top = getTop()
      if (Math.abs(top - last) >= 0.5) {
        last = top
        stable = 0
        started = true
      } else if (started) {
        stable += 1
      }
      if (started && stable >= 2) {
        finish()
        return
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
  })
}

/** Scroll so the annotation's end badge sits near the middle of the transcript viewport. */
export function revealAnnotation(annotation: Annotation): Promise<void> {
  const geometry = measureSourceMarker(annotation.range, annotation.source)
  if (geometry === null) return Promise.resolve()
  const scroller = findScrollableAncestor(annotation.source)
  if (scroller !== null) {
    const rect = scroller.getBoundingClientRect()
    const top = Math.max(rect.top, 0)
    const bottom = Math.min(rect.bottom, window.innerHeight)
    const usable = Math.max(bottom - top, 120)
    const desiredY = top + Math.min(Math.max(usable * 0.4, 72), Math.max(72, usable - 96))
    const delta = geometry.badgeTop - desiredY
    if (Math.abs(delta) < 6) return Promise.resolve()
    scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: 'smooth' })
    return waitForScrollEnd(() => scroller.scrollTop)
  }
  const desiredY = Math.min(Math.max(window.innerHeight * 0.4, 72), Math.max(72, window.innerHeight - 160))
  const delta = geometry.badgeTop - desiredY
  if (Math.abs(delta) < 6) return Promise.resolve()
  window.scrollTo({ top: window.scrollY + delta, behavior: 'smooth' })
  return waitForScrollEnd(() => window.scrollY)
}
