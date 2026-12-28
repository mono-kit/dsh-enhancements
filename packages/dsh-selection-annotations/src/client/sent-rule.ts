/** User-text rule: recognise the structured annotation block in durable user messages. */

import { parseAnnotationBlock, SENT_ANNOTATION_NODE_ID } from './model.ts'

export const sentAnnotationsRule = {
  id: SENT_ANNOTATION_NODE_ID,
  order: 1,
  match(text: string, from: number) {
    const block = parseAnnotationBlock(text, from)
    if (block === null) return undefined
    return {
      id: SENT_ANNOTATION_NODE_ID,
      start: block.start,
      end: block.end,
      data: { annotations: block.annotations },
    }
  },
}
