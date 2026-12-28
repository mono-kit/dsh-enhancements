/** Content preview shown when hovering or focusing a numbered annotation badge. */

import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { excerpt } from './model.ts'
import type { Translate } from './locales.ts'
import type { Annotation } from './store.ts'

function BubbleGlyph(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.6 3.4h10.8v7.1c0 .9-.7 1.6-1.6 1.6H6.7l-2.8 1.9v-1.9H2.6z" />
      <path d="M5 6h6M5 8.4h3.8" />
    </svg>
  )
}

/** Portalled so the transcript cannot paint over the preview; follows the badge while it is open. */
export function BadgeHoverCard({ annotation, t }: { readonly annotation: Annotation; readonly t: Translate }): ReactNode {
  const cardRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let frame = 0
    const update = (): void => {
      const card = cardRef.current
      const badge = document.querySelector(`[data-dsh-sa-number="${CSS.escape(annotation.id)}"]`)
      if (card !== null && badge !== null) {
        const rect = badge.getBoundingClientRect()
        const width = card.offsetWidth
        const height = card.offsetHeight
        const left = Math.min(Math.max(8, rect.right - width), Math.max(8, window.innerWidth - width - 8))
        let top = rect.top - height - 8
        if (top < 8) top = rect.bottom + 8
        if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8)
        card.style.left = `${Math.round(left)}px`
        card.style.top = `${Math.round(top)}px`
        card.style.visibility = 'visible'
      }
      frame = window.requestAnimationFrame(update)
    }
    frame = window.requestAnimationFrame(update)
    return () => { window.cancelAnimationFrame(frame) }
  }, [annotation.id])

  return createPortal(
    <div ref={cardRef} className="dsh-sa-hovercard" role="tooltip" data-dsh-sa-hovercard="">
      <span className="dsh-sa-hovercard__head">
        <span className="dsh-sa-hovercard__icon"><BubbleGlyph /></span>
        <span>{t('annotation')} {annotation.num}</span>
      </span>
      <span className="dsh-sa-hovercard__quote">“{excerpt(annotation.quote, 260)}”</span>
      {annotation.comment !== '' && (
        <span className="dsh-sa-hovercard__comment">{excerpt(annotation.comment, 240)}</span>
      )}
    </div>,
    document.body,
  )
}
