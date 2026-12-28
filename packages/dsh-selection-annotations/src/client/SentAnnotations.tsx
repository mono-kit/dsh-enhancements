/** Codex-style annotation cards rendered inside a sent user message. */

import type { ReactNode } from 'react'
import { excerpt } from './model.ts'

interface SentAnnotationNode {
  readonly data: {
    readonly annotations: readonly { readonly text: string; readonly annotation: string }[]
  }
}

function BubbleGlyph(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.6 3.4h10.8v7.1c0 .9-.7 1.6-1.6 1.6H6.7l-2.8 1.9v-1.9H2.6z" />
      <path d="M5 6h6M5 8.4h3.8" />
    </svg>
  )
}

/** Renders parsed structured annotation items as compact feedback cards instead of quote blocks. */
export function SentAnnotations({ node }: { readonly node: SentAnnotationNode }): ReactNode {
  return (
    <span className="dsh-sa-sent" data-dsh-sa-sent="">
      {node.data.annotations.map((item, index) => (
        <span
          key={index}
          className="dsh-sa-sent__card"
          data-dsh-sa-sent-card=""
          title={item.annotation === '' ? item.text : `${item.text}\n\n${item.annotation}`}
        >
          <span className="dsh-sa-sent__head">
            <span className="dsh-sa-sent__icon"><BubbleGlyph /></span>
            {item.annotation.trim() !== '' && (
              <span className="dsh-sa-sent__comment">{excerpt(item.annotation, 120)}</span>
            )}
          </span>
          <span className="dsh-sa-sent__quote">“{excerpt(item.text, 220)}”</span>
        </span>
      ))}
    </span>
  )
}
