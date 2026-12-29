/** Locate eligible assistant-reply selections in DSH's Chat DOM. */

import type { PendingSelection } from './store.ts'

const SOURCE_SELECTOR = '[data-text-interaction-source]'
const FLOW_SELECTOR = '[data-chat-flow-kind]'
const SESSION_SELECTOR = '[data-conversation-session]'
const EXCLUDED_ANCESTORS = '[hidden], [inert], [data-text-interaction-exclude], [data-variant="think"], button, input, textarea, [contenteditable="true"]'
/** DSH 0.4.0-rc.1 names a reply step "assistant-step"; newer builds use "assistant". */
const ASSISTANT_FLOW_KINDS = new Set(['assistant', 'assistant-step'])
const PROJECTED_BLOCK_TAGS = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT', 'FIGCAPTION',
  'FIGURE', 'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'LI', 'MAIN',
  'NAV', 'OL', 'P', 'PRE', 'SECTION', 'TABLE', 'TBODY', 'TFOOT', 'THEAD', 'TR', 'UL',
])

function parentElementOf(node: Node): Element | null {
  return node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement
}

function closestFrom(node: Node, selector: string): Element | null {
  return parentElementOf(node)?.closest(selector) ?? null
}

function sourceOf(node: Node): HTMLElement | null {
  if (closestFrom(node, EXCLUDED_ANCESTORS) !== null) return null
  const source = closestFrom(node, SOURCE_SELECTOR)
  if (source === null) return null
  if (source.closest(EXCLUDED_ANCESTORS) !== null) return null
  const kind = source.closest(FLOW_SELECTOR)?.getAttribute('data-chat-flow-kind') ?? null
  if (kind === null || !ASSISTANT_FLOW_KINDS.has(kind)) return null
  return source as HTMLElement
}

function isExcludedElement(element: Element): boolean {
  if (element.matches(EXCLUDED_ANCESTORS) || element.matches('.katex-mathml, .sr-only')) return true
  return element.getAttribute('aria-hidden') === 'true' && !element.classList.contains('katex-html')
}

function appendProjectedText(node: Node, parts: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    parts.push((node as Text).data.replace(/\r\n?/gu, '\n'))
    return
  }
  if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    for (const child of node.childNodes) appendProjectedText(child, parts)
    return
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return
  const element = node as Element
  if (isExcludedElement(element)) return
  if (element.tagName === 'BR') {
    parts.push('\n')
    return
  }
  const block = PROJECTED_BLOCK_TAGS.has(element.tagName)
  if (block && parts.length > 0 && !parts[parts.length - 1]!.endsWith('\n')) parts.push('\n')
  for (const child of element.childNodes) appendProjectedText(child, parts)
  if (block && parts.length > 0 && !parts[parts.length - 1]!.endsWith('\n')) parts.push('\n')
}

/**
 * Project selected DOM text without renderer chrome (code labels, copy buttons, hidden nodes),
 * keeping paragraph/code-block boundaries so the annotation does not send UI decoration to the model.
 */
export function projectedSelectionText(range: Range): string {
  const parts: string[] = []
  appendProjectedText(range.cloneContents(), parts)
  return parts.join('').replace(/\n{3,}/gu, '\n\n').trim()
}

/** Return the visible composer belonging to this Session (main chat or an embedded Side chat). */
export function activeComposerForSession(sessionId: string, doc: Document = document): { card: HTMLElement; input: HTMLElement } | null {
  for (const root of doc.querySelectorAll('[data-conversation-session]')) {
    if (!(root instanceof HTMLElement) || root.getAttribute('data-conversation-session') !== sessionId) continue
    for (const card of root.querySelectorAll('[data-composer-card]')) {
      if (!(card instanceof HTMLElement) || card.closest('[data-conversation-session]') !== root) continue
      const input = card.querySelector('[data-composer-input="true"]')
      if (!(input instanceof HTMLElement)) continue
      const rect = input.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) return { card, input }
    }
  }
  return null
}

/**
 * Read a browser selection that lies in a settled assistant markdown source.
 * Cross-source selections, reasoning rows, user bubbles and tool output are ignored,
 * leaving DSH's own Quote text / Side conversation behavior untouched.
 */
export function readAssistantSelection(doc: Document = document): PendingSelection | null {
  const selection = doc.getSelection()
  if (selection === null || selection.rangeCount !== 1 || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  if (range.collapsed) return null
  const source = sourceOf(range.startContainer)
  if (source === null || sourceOf(range.endContainer) !== source) return null
  const holder = source.closest(SESSION_SELECTOR)
  const sessionId = holder?.getAttribute('data-conversation-session')
  if (!sessionId) return null
  const quote = projectedSelectionText(range)
  if (quote === '') return null
  const hasVisibleRect = [...range.getClientRects()].some(rect => rect.width > 0 && rect.height > 0)
  if (!hasVisibleRect) return null
  return { sessionId, quote, range: range.cloneRange(), source }
}

/**
 * Read the geometry needed to place a marker in the gutter left of the source.
 * Returns null once the DOM nodes behind the Range were replaced or hidden.
 */
export function measureSourceMarker(range: Range, source: HTMLElement): {
  readonly textRects: readonly DOMRect[]
  readonly markerLeft: number
  readonly markerTop: number
  readonly badgeLeft: number
  readonly badgeTop: number
} | null {
  if (!source.isConnected || !range.startContainer.isConnected || !range.endContainer.isConnected) return null
  let textRects: DOMRect[]
  try {
    textRects = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0)
  } catch {
    return null
  }
  const first = textRects[0]
  const last = textRects[textRects.length - 1]
  if (first === undefined || last === undefined) return null
  const sourceRect = source.getBoundingClientRect()
  if (sourceRect.width <= 0 || sourceRect.height <= 0) return null
  return {
    textRects,
    // Directly to the left of the first selected character, not in a column gutter.
    markerLeft: first.left - 6 - 20,
    markerTop: first.top + (first.height - 20) / 2,
    // Like Codex, a committed annotation's number sits just after the selected text's end.
    badgeLeft: last.right + 3,
    badgeTop: last.top + (last.height - 20) / 2,
  }
}
