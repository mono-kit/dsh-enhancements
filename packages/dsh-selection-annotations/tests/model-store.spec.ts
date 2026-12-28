import { describe, expect, it, vi } from 'vitest'
import {
  cleanComment, composeComposerMessage, excerpt, formatAnnotation, formatAnnotations, formatQuote,
  parseAnnotationBlock, serializeAnnotationBlock, SENT_ANNOTATION_NODE_ID,
} from '../src/client/model.ts'
import { sentAnnotationsRule } from '../src/client/sent-rule.ts'
import { AnnotationStore } from '../src/client/store.ts'

function fakeRange(): Range {
  return {} as Range
}

function fakeSource(): HTMLElement {
  return {} as HTMLElement
}

function pending(store: AnnotationStore, sessionId: string, quote: string, range: Range = fakeRange()) {
  return store.setPending({ sessionId, quote, range, source: fakeSource() })
}

describe('annotation Markdown', () => {
  it('encodes multi-line quotes as Markdown blockquotes and keeps empty lines', () => {
    expect(formatQuote('first line\r\n\r\nlast line')).toBe('> first line\n>\n> last line')
    expect(formatQuote('  trailing   ')).toBe('>   trailing')
  })

  it('trims comments, normalizes newlines and omits an empty comment', () => {
    expect(cleanComment('  one\r\ntwo  ')).toBe('one\ntwo')
    expect(formatAnnotation('quoted', '')).toBe('> quoted')
    expect(formatAnnotation('quoted', '   ')).toBe('> quoted')
    expect(formatAnnotation('quoted', '  add this  ')).toBe('> quoted\n\nadd this')
  })

  it('joins a batch with blank lines between annotations', () => {
    expect(formatAnnotations([
      { quote: 'one', comment: 'first' },
      { quote: 'two', comment: '' },
      { quote: 'three', comment: 'third' },
    ])).toBe('> one\n\nfirst\n\n> two\n\n> three\n\nthird')
  })

  it('serializes Codex-style structured annotations and parses the block back', () => {
    const block = serializeAnnotationBlock([
      { quote: 'one\nline', comment: ' first ' },
      { quote: 'two', comment: '' },
    ])
    expect(block.startsWith('# Response annotations:\n')).toBe(true)
    expect(block).toContain('<response-annotations>\n[')
    const parsed = parseAnnotationBlock(`prefix ${block} suffix`)
    expect(parsed).not.toBeNull()
    expect(parsed?.annotations).toEqual([
      { text: 'one\nline', annotation: 'first' },
      { text: 'two', annotation: '' },
    ])
    expect(parsed?.start).toBe('prefix '.length)
    expect(parseAnnotationBlock('prefix without a block')).toBeNull()
    expect(parseAnnotationBlock('# Response annotations:\n<response-annotations>\n{"bad":1}\n</response-annotations>')).toBeNull()
  })

  it('puts the structured annotation block in front of the typed composer draft', () => {
    const composed = composeComposerMessage('  Please apply these edits.  ', [
      { quote: 'one', comment: 'first' },
      { quote: 'two', comment: '' },
    ])
    expect(composed.startsWith('# Response annotations:\n')).toBe(true)
    expect(composed.endsWith('\n\nPlease apply these edits.  ')).toBe(true)
    const parsed = parseAnnotationBlock(composed)
    expect(parsed?.annotations).toEqual([
      { text: 'one', annotation: 'first' },
      { text: 'two', annotation: '' },
    ])
    const only = composeComposerMessage('', [{ quote: 'only', comment: 'note' }])
    expect(parseAnnotationBlock(only)?.end).toBe(only.length)
  })

  it('routes the whole structured block to the sent-annotation user-text node', () => {
    const composed = composeComposerMessage('prompt after', [
      { quote: 'one', comment: 'first' },
      { quote: 'two', comment: 'second' },
    ])
    const node = sentAnnotationsRule.match(composed, 0)
    expect(node).toMatchObject({ id: SENT_ANNOTATION_NODE_ID, start: 0 })
    expect(node?.data.annotations).toHaveLength(2)
    expect(composed.slice(node!.end).trim()).toBe('prompt after')
    expect(sentAnnotationsRule.match('ordinary user text', 0)).toBeUndefined()
  })

  it('builds a compact single-line excerpt', () => {
    expect(excerpt('  one\n two  ', 20)).toBe('one two')
    expect(excerpt('1234567890', 5)).toBe('12345…')
  })
})

describe('AnnotationStore', () => {
  it('coalesces repeated pending selections and clears them', () => {
    const store = new AnnotationStore()
    const listener = vi.fn()
    store.subscribe(listener)
    const range = fakeRange()
    pending(store, 's1', 'same text', range)
    pending(store, 's1', 'same text', range)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(store.getPending()?.quote).toBe('same text')
    pending(store, 's1', 'different', range)
    expect(listener).toHaveBeenCalledTimes(2)
    store.clearPending()
    store.clearPending()
    expect(store.getPending()).toBeNull()
    expect(listener).toHaveBeenCalledTimes(3)
  })

  it('turns a pending selection into a new annotation being edited', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'selected text')
    const annotation = store.startFromPending()
    expect(annotation).toMatchObject({ sessionId: 's1', num: 1, quote: 'selected text', comment: '', kind: 'new' })
    expect(store.getPending()).toBeNull()
    expect(store.getEditing('s1')?.id).toBe(annotation?.id)
    expect(store.startFromPending()).toBeNull()
  })

  it('adds new annotations as cards and gives each a number', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'first')
    const first = store.startFromPending()!
    expect(store.addAnnotation('s1', first.id, '  note one  ')).toBe(true)
    expect(first).toMatchObject({ kind: 'saved', comment: 'note one' })
    expect(store.getEditing('s1')).toBeNull()

    pending(store, 's1', 'second')
    const second = store.startFromPending()!
    expect(second.num).toBe(2)
    expect(store.addAnnotation('s1', second.id, '')).toBe(true)
    expect(store.getSaved('s1').map(item => [item.num, item.quote, item.comment])).toEqual([
      [1, 'first', 'note one'],
      [2, 'second', ''],
    ])
  })

  it('keeps annotations isolated by Session', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const one = store.startFromPending()!
    store.addAnnotation('s1', one.id, '')
    pending(store, 's2', 'two')
    const two = store.startFromPending()!
    expect(store.getAnnotations('s1')).toHaveLength(1)
    expect(store.getAnnotations('s1')[0]).toMatchObject({ kind: 'saved', num: 1 })
    expect(store.getAnnotations('s2')).toHaveLength(1)
    expect(two.num).toBe(1)
    expect(store.getAnnotations('unknown')).toHaveLength(0)
  })

  it('keeps at most one open editor across Sessions', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    store.startFromPending()
    pending(store, 's2', 'two')
    const two = store.startFromPending()!
    expect(store.getAnnotations('s1')).toHaveLength(0)
    expect(store.getEditing('s1')).toBeNull()
    expect(store.getEditing('s2')?.id).toBe(two.id)
    expect(store.getEditingAnnotations().map(item => item.id)).toEqual([two.id])
  })

  it('opens saved annotations for editing and saves only explicit edits', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const a = store.startFromPending()!
    store.addAnnotation('s1', a.id, 'old')
    expect(store.editAnnotation('s1', a.id)).toBe(true)
    expect(store.getEditing('s1')?.id).toBe(a.id)
    expect(store.saveAnnotation('s1', a.id, 'new')).toBe(true)
    expect(store.getAnnotations('s1')[0]).toMatchObject({ kind: 'saved', comment: 'new' })
    expect(store.getEditing('s1')).toBeNull()
  })

  it('discards an unsaved annotation on cancel and switching cards', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const saved = store.startFromPending()!
    store.addAnnotation('s1', saved.id, 'saved')
    pending(store, 's1', 'two')
    store.startFromPending()
    expect(store.getAnnotations('s1')).toHaveLength(2)
    store.cancelEditing('s1')
    expect(store.getAnnotations('s1')).toHaveLength(1)
    expect(store.getEditing('s1')).toBeNull()
    pending(store, 's1', 'three')
    store.startFromPending()
    expect(store.editAnnotation('s1', saved.id)).toBe(true)
    expect(store.getAnnotations('s1')).toEqual([saved])
    expect(store.getEditing('s1')?.id).toBe(saved.id)
  })

  it('renumbers contiguous markers when one is removed', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const first = store.startFromPending()!
    store.addAnnotation('s1', first.id, '')
    pending(store, 's1', 'two')
    const second = store.startFromPending()!
    store.addAnnotation('s1', second.id, '')
    pending(store, 's1', 'three')
    const third = store.startFromPending()!
    store.addAnnotation('s1', third.id, '')
    expect(store.removeAnnotation('s1', second.id)).toBe(true)
    expect(store.removeAnnotation('s1', 'missing')).toBe(false)
    expect(store.getSaved('s1').map(item => [item.quote, item.num])).toEqual([['one', 1], ['three', 2]])
    expect(store.getAnnotations('s1')[0]).toBe(first)
    expect(store.getAnnotations('s1')[1]).toBe(third)
  })

  it('removes only sent annotations and preserves the rest', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const first = store.startFromPending()!
    store.addAnnotation('s1', first.id, '')
    pending(store, 's1', 'two')
    const second = store.startFromPending()!
    store.addAnnotation('s1', second.id, '')
    pending(store, 's1', 'three')
    const third = store.startFromPending()!
    store.removeAfterSend('s1', [first.id, third.id])
    expect(store.getAnnotations('s1')).toHaveLength(1)
    expect(store.getAnnotations('s1')[0]).toMatchObject({ quote: 'two', num: 1, kind: 'saved' })
    store.removeAfterSend('s1', ['missing'])
    expect(store.getAnnotations('s1')).toHaveLength(1)
  })

  it('clears all browser state on demand', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    store.startFromPending()
    store.clearAll()
    expect(store.getPending()).toBeNull()
    expect(store.getAllAnnotations()).toHaveLength(0)
  })
})
