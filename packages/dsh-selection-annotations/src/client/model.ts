/** Pure formatting helpers shared by the composer dock and tests. */

/** One annotation as it is serialized into user content. */
export interface AnnotationLike {
  readonly quote: string
  readonly comment: string
}

/** Keyed user-text renderer registered for the structured annotation block. */
export const SENT_ANNOTATION_NODE_ID = 'monozx-selection-annotations-sent'

const SENT_HEADER = '# Response annotations:'
const SENT_HINT = 'The user annotated parts of your previous response. Treat each item as feedback on the quoted text.'
const SENT_OPEN = '<response-annotations>'
const SENT_CLOSE = '</response-annotations>'
const SENT_PREFIX = `${SENT_HEADER}\n${SENT_HINT}\n\n${SENT_OPEN}\n`
const SENT_SUFFIX = `\n${SENT_CLOSE}`

/** The structured items sent to the model (and parsed back by the client renderer). */
export interface SentAnnotationItem {
  readonly text: string
  readonly annotation: string
}

/** One parsed annotation block and its original UTF-16 range in the user message. */
export interface ParsedAnnotationBlock {
  readonly start: number
  readonly end: number
  readonly annotations: readonly SentAnnotationItem[]
}

/** Normalize line endings and trim surrounding whitespace from a comment. */
export function cleanComment(comment: string): string {
  return comment.replace(/\r\n?/gu, '\n').trim()
}

/** Encode the selected text as a Markdown blockquote, preserving its line breaks. */
export function formatQuote(quote: string): string {
  const normalized = quote.replace(/\r\n?/gu, '\n').replace(/\s+$/u, '')
  return normalized.split('\n').map(line => line.length > 0 ? `> ${line}` : '>').join('\n')
}

/** Encode one annotation as a blockquote followed by its optional comment. */
export function formatAnnotation(quote: string, comment: string): string {
  const quoted = formatQuote(quote)
  const body = cleanComment(comment)
  return body === '' ? quoted : `${quoted}\n\n${body}`
}

/** Serialize several annotations into one message, separated by blank lines. */
export function formatAnnotations(annotations: readonly AnnotationLike[]): string {
  return annotations.map(item => formatAnnotation(item.quote, item.comment)).join('\n\n')
}

/**
 * Codex-style structured annotation block. The model gets a readable heading, an instruction and a
 * JSON array; our user-text rule turns the same block into annotation cards inside the sent bubble.
 */
export function serializeAnnotationBlock(annotations: readonly AnnotationLike[]): string {
  const items: SentAnnotationItem[] = annotations.map(item => ({
    text: item.quote.replace(/\r\n?/gu, '\n'),
    annotation: cleanComment(item.comment),
  }))
  return `${SENT_PREFIX}${JSON.stringify(items, null, 2)}${SENT_SUFFIX}`
}

/** Find and parse one structured annotation block at or after `from`; malformed blocks are ignored. */
export function parseAnnotationBlock(text: string, from = 0): ParsedAnnotationBlock | null {
  let search = from
  while (search <= text.length) {
    const start = text.indexOf(SENT_PREFIX, search)
    if (start === -1) return null
    const jsonStart = start + SENT_PREFIX.length
    const close = text.indexOf(SENT_SUFFIX, jsonStart)
    if (close === -1) return null
    try {
      const raw: unknown = JSON.parse(text.slice(jsonStart, close))
      if (Array.isArray(raw) && raw.length > 0 && raw.every(item =>
        item !== null && typeof item === 'object'
        && typeof (item as { text?: unknown }).text === 'string'
        && typeof (item as { annotation?: unknown }).annotation === 'string')) {
        const annotations = raw.map(item => ({
          text: (item as { text: string }).text,
          annotation: (item as { annotation: string }).annotation,
        }))
        return { start, end: close + SENT_SUFFIX.length, annotations }
      }
    } catch {
      // Not our JSON block; keep looking for a later well-formed block.
    }
    search = start + SENT_HEADER.length
  }
  return null
}

/**
 * The outgoing composer message: saved annotations first (Codex-style structured block), then the typed draft.
 * The draft is never changed while the user types; this is only assembled for one submission.
 */
export function composeComposerMessage(draft: string, annotations: readonly AnnotationLike[]): string {
  const block = serializeAnnotationBlock(annotations)
  const typed = draft.replace(/^\s+/u, '')
  return typed === '' ? block : `${block}\n\n${typed}`
}

/** A short one-line preview of selected text for cards and editor headers. */
export function excerpt(text: string, max: number): string {
  const flat = text.replace(/\s+/gu, ' ').trim()
  let units = 0
  let characters = 0
  for (const character of flat) {
    if (characters === max) return `${flat.slice(0, units).trimEnd()}…`
    units += character.length
    characters += 1
  }
  return flat
}
