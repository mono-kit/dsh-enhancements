import { describe, expect, it, vi } from 'vitest'
import {
  cleanComment, composeComposerMessage, excerpt, formatAnnotation, formatAnnotations, formatQuote,
  parseAnnotationBlock, serializeAnnotationBlock, SENT_ANNOTATION_NODE_ID,
} from '../src/client/model.ts'
import { sentAnnotationsRule } from '../src/client/sent-rule.ts'
import { shouldUseNativeSubmit } from '../src/client/send-policy.ts'
import { SessionSendGate } from '../src/client/send-gate.ts'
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

  it('never splits an emoji surrogate pair while excerpting', () => {
    expect(excerpt('1234😀tail', 5)).toBe('1234😀…')
    expect(excerpt('😀😀', 1)).toBe('😀…')
    expect(excerpt('😀😀', 2)).toBe('😀😀')
  })
})

describe('send policy and in-flight gate', () => {
  it('keeps queue sends on the direct path but sends steer gestures through the native machine', () => {
    expect(shouldUseNativeSubmit('follow up', 'Send message')).toBe(false)
    expect(shouldUseNativeSubmit('follow up', 'Queue message')).toBe(false)
    expect(shouldUseNativeSubmit('follow up', 'Steer message')).toBe(true)
    expect(shouldUseNativeSubmit('follow up', '插话发送')).toBe(true)
    expect(shouldUseNativeSubmit('follow up', 'Unknown future label')).toBe(true)
    expect(shouldUseNativeSubmit('', 'Steer message')).toBe(false)
    expect(shouldUseNativeSubmit('follow up', null)).toBe(false)
  })

  it('allows one in-flight send per Session and releases after settlement', () => {
    const gate = new SessionSendGate()
    expect(gate.tryEnter('one')).toBe(true)
    expect(gate.tryEnter('one')).toBe(false)
    expect(gate.tryEnter('two')).toBe(true)
    gate.leave('one')
    expect(gate.tryEnter('one')).toBe(true)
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

  it('commits the previous editor instead of deleting it when another Session starts annotating', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    store.startFromPending()
    store.setDraftComment('s1', store.getEditing('s1')!.id, 'typed in one')
    pending(store, 's2', 'two')
    const two = store.startFromPending()!
    expect(store.getSaved('s1')).toHaveLength(1)
    expect(store.getSaved('s1')[0]).toMatchObject({ quote: 'one', comment: 'typed in one', num: 1, kind: 'saved' })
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

  it('commits a new annotation with its typed draft when switching cards and leaves no orphan', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const saved = store.startFromPending()!
    store.addAnnotation('s1', saved.id, 'saved')
    pending(store, 's1', 'two')
    const typed = store.startFromPending()!
    store.setDraftComment('s1', typed.id, 'typed before switch')
    pending(store, 's1', 'three')
    const three = store.startFromPending()!
    expect(store.getAnnotations('s1')).toHaveLength(3)
    expect(store.getAnnotations('s1').every(item => item.kind === 'saved' || item.id === three.id)).toBe(true)
    expect(store.getSaved('s1').map(item => [item.quote, item.comment, item.num])).toEqual([
      ['one', 'saved', 1],
      ['two', 'typed before switch', 2],
    ])
    store.setDraftComment('s1', three.id, 'typed three')
    expect(store.editAnnotation('s1', saved.id)).toBe(true)
    expect(store.getEditing('s1')?.id).toBe(saved.id)
    expect(store.getSaved('s1').map(item => [item.quote, item.comment, item.num])).toEqual([
      ['one', 'saved', 1],
      ['two', 'typed before switch', 2],
      ['three', 'typed three', 3],
    ])
  })

  it('discards only the draft on cancel and keeps saved or new-block semantics', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const first = store.startFromPending()!
    store.addAnnotation('s1', first.id, 'saved')
    store.editAnnotation('s1', first.id)
    store.setDraftComment('s1', first.id, 'unsaved edit')
    store.cancelEditing('s1')
    expect(store.getEditing('s1')).toBeNull()
    expect(store.getSaved('s1')[0]).toMatchObject({ quote: 'one', comment: 'saved' })
    pending(store, 's1', 'two')
    const second = store.startFromPending()!
    store.setDraftComment('s1', second.id, 'typed new')
    store.cancelEditing('s1')
    expect(store.getAnnotations('s1').map(item => item.id)).toEqual([first.id])
  })

  it('stages editor text for send without closing the editor until the send settles', () => {
    const store = new AnnotationStore()
    pending(store, 's1', 'one')
    const first = store.startFromPending()!
    store.setDraftComment('s1', first.id, '  ready to send  ')
    expect(store.stageForSend('s1', first.id, '  ready to send  ')).toBe(true)
    expect(first).toMatchObject({ kind: 'saved', comment: 'ready to send' })
    expect(store.getEditing('s1')?.id).toBe(first.id)
    expect(store.getSaved('s1').map(item => item.comment)).toEqual(['ready to send'])
    store.removeAfterSend('s1', [first.id])
    expect(store.getEditing('s1')).toBeNull()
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
