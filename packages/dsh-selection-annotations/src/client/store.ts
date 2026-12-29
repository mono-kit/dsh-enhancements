/**
 * Per-Session annotation state. Everything lives in browser memory for the
 * lifetime of the plugin: annotations disappear when they are sent, removed,
 * or the plugin unloads. No Session events or Host data are written.
 */

import { cleanComment } from './model.ts'

/** A newly created annotation has not been added yet; saved annotations can be edited and batched. */
export type AnnotationKind = 'new' | 'saved'

/** One annotation anchored to a live DOM Range selected from an assistant reply. */
export interface Annotation {
  readonly id: string
  readonly sessionId: string
  num: number
  readonly quote: string
  comment: string
  /** Latest editor text before it is committed; kept out of the serialized comment until Save. */
  draft?: string
  kind: AnnotationKind
  readonly range: Range
  readonly source: HTMLElement
  readonly createdAt: number
}

/** A browser selection waiting for the user to press +. */
export interface PendingSelection {
  readonly sessionId: string
  readonly quote: string
  readonly range: Range
  readonly source: HTMLElement
}

interface SessionState {
  readonly annotations: Annotation[]
  editingId: string | null
}

const EMPTY_ANNOTATIONS: readonly Annotation[] = []

function sameRange(left: Range, right: Range): boolean {
  return left.startContainer === right.startContainer
    && left.startOffset === right.startOffset
    && left.endContainer === right.endContainer
    && left.endOffset === right.endOffset
}

function samePending(left: PendingSelection | null, right: PendingSelection | null): boolean {
  if (left === right) return true
  if (left === null || right === null) return false
  return left.sessionId === right.sessionId
    && left.quote === right.quote
    && sameRange(left.range, right.range)
}

/** External store consumed by the overlay and the composer dock via useSyncExternalStore. */
export class AnnotationStore {
  private readonly sessions = new Map<string, SessionState>()
  private readonly listeners = new Set<() => void>()
  private pending: PendingSelection | null = null
  private version = 0
  private seq = 0
  private order = 0

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  readonly getVersion = (): number => this.version

  private notify(): void {
    this.version += 1
    for (const listener of [...this.listeners]) listener()
  }

  private ensure(sessionId: string): SessionState {
    let state = this.sessions.get(sessionId)
    if (state === undefined) {
      state = { annotations: [], editingId: null }
      this.sessions.set(sessionId, state)
    }
    return state
  }

  /** The live selection waiting for +, if any. */
  getPending(): PendingSelection | null {
    return this.pending
  }

  /** Replace the pending selection; repeated selectionchange deliveries are ignored. */
  setPending(next: PendingSelection | null): void {
    if (samePending(this.pending, next)) return
    this.pending = next
    this.notify()
  }

  /** Drop the pending selection once the browser no longer owns it. */
  clearPending(): void {
    if (this.pending === null) return
    this.pending = null
    this.notify()
  }

  getAnnotations(sessionId: string): readonly Annotation[] {
    return this.sessions.get(sessionId)?.annotations ?? EMPTY_ANNOTATIONS
  }

  getAnnotation(sessionId: string, id: string): Annotation | undefined {
    return this.sessions.get(sessionId)?.annotations.find(item => item.id === id)
  }

  getEditing(sessionId: string): Annotation | null {
    const state = this.sessions.get(sessionId)
    if (state === undefined || state.editingId === null) return null
    return state.annotations.find(item => item.id === state.editingId) ?? null
  }

  /** The annotation currently being edited in each Session (at most one editor across all Sessions). */
  getEditingAnnotations(): readonly Annotation[] {
    return this.getAllAnnotations().filter(item => this.sessions.get(item.sessionId)?.editingId === item.id)
  }

  getSaved(sessionId: string): readonly Annotation[] {
    return this.getAnnotations(sessionId).filter(item => item.kind === 'saved').sort((a, b) => a.num - b.num)
  }

  /** Every annotation in every Session, for the frame-wide overlay. */
  getAllAnnotations(): readonly Annotation[] {
    return [...this.sessions.values()].flatMap(state => state.annotations)
  }

  /** Turn the pending browser selection into a new annotation editor. */
  startFromPending(): Annotation | null {
    const pending = this.pending
    if (pending === null) return null
    // Keyboard/AT activation of + bypasses the outside-pointer auto-save. Commit the previous
    // editor (including a provisional new annotation) so no hidden new item or typed edit is lost.
    for (const state of this.sessions.values()) this.commitEditing(state)
    const state = this.ensure(pending.sessionId)
    const annotation: Annotation = {
      id: `sa-${++this.seq}`,
      sessionId: pending.sessionId,
      num: state.annotations.length + 1,
      quote: pending.quote,
      comment: '',
      kind: 'new',
      range: pending.range,
      source: pending.source,
      createdAt: ++this.order,
    }
    state.annotations.push(annotation)
    state.editingId = annotation.id
    this.pending = null
    this.notify()
    return annotation
  }

  /** Open an existing saved annotation in the dock editor. */
  editAnnotation(sessionId: string, id: string): boolean {
    const state = this.sessions.get(sessionId)
    if (state === undefined || !state.annotations.some(item => item.id === id)) return false
    if (state.editingId === id) return true
    for (const candidate of this.sessions.values()) {
      if (candidate === state && candidate.editingId === id) continue
      this.commitEditing(candidate)
    }
    state.editingId = id
    this.notify()
    return true
  }

  /** Commit a new annotation into a saved composer card. */
  addAnnotation(sessionId: string, id: string, comment: string): boolean {
    const state = this.sessions.get(sessionId)
    const annotation = state?.annotations.find(item => item.id === id)
    if (state === undefined || annotation === undefined || annotation.kind !== 'new') return false
    annotation.comment = cleanComment(comment)
    delete annotation.draft
    annotation.kind = 'saved'
    state.editingId = null
    this.notify()
    return true
  }

  /** Commit edits to an already-saved annotation without sending anything. */
  saveAnnotation(sessionId: string, id: string, comment: string): boolean {
    const state = this.sessions.get(sessionId)
    const annotation = state?.annotations.find(item => item.id === id && item.kind === 'saved')
    if (state === undefined || annotation === undefined) return false
    annotation.comment = cleanComment(comment)
    delete annotation.draft
    state.editingId = null
    this.notify()
    return true
  }

  /** Remember uncommitted editor text so switching/unmounting cannot silently lose it. */
  setDraftComment(sessionId: string, id: string, comment: string): void {
    const state = this.sessions.get(sessionId)
    if (state === undefined || state.editingId !== id) return
    const annotation = state.annotations.find(item => item.id === id)
    if (annotation !== undefined) annotation.draft = comment
  }

  /**
   * Commit the editor text for sending but keep the editor mounted until Host acceptance.
   * On failure the text remains saved and visible beside the error; on success removeAfterSend closes it.
   */
  stageForSend(sessionId: string, id: string, comment: string): boolean {
    const state = this.sessions.get(sessionId)
    const annotation = state?.annotations.find(item => item.id === id)
    if (state === undefined || annotation === undefined) return false
    annotation.comment = cleanComment(comment)
    delete annotation.draft
    annotation.kind = 'saved'
    state.editingId = id
    this.notify()
    return true
  }

  /** Discard the editor; a never-added annotation is deleted with it. */
  cancelEditing(sessionId: string): void {
    const state = this.sessions.get(sessionId)
    if (state === undefined || state.editingId === null) return
    const annotation = state.annotations.find(item => item.id === state.editingId)
    const index = annotation === undefined ? -1 : state.annotations.indexOf(annotation)
    if (index !== -1 && annotation!.kind === 'new') {
      state.annotations.splice(index, 1)
      this.renumber(state)
    }
    if (annotation !== undefined) delete annotation.draft
    state.editingId = null
    this.notify()
  }

  /** Delete one annotation and its marker; remaining numbers stay contiguous. */
  removeAnnotation(sessionId: string, id: string): boolean {
    const state = this.sessions.get(sessionId)
    if (state === undefined) return false
    const index = state.annotations.findIndex(item => item.id === id)
    if (index === -1) return false
    state.annotations.splice(index, 1)
    if (state.editingId === id) state.editingId = null
    this.renumber(state)
    this.notify()
    return true
  }

  /** Remove annotations after the Host accepted their outgoing message. */
  removeAfterSend(sessionId: string, ids: readonly string[]): void {
    const state = this.sessions.get(sessionId)
    if (state === undefined) return
    const sent = new Set(ids)
    const before = state.annotations.length
    for (let index = state.annotations.length - 1; index >= 0; index -= 1) {
      if (sent.has(state.annotations[index]!.id)) state.annotations.splice(index, 1)
    }
    if (state.editingId !== null && sent.has(state.editingId)) state.editingId = null
    if (state.annotations.length === before) return
    this.renumber(state)
    this.notify()
  }

  /** Test-only reset. */
  clearAll(): void {
    this.sessions.clear()
    this.pending = null
    this.notify()
  }

  private renumber(state: SessionState): void {
    state.annotations.sort((a, b) => a.createdAt - b.createdAt)
    state.annotations.forEach((item, index) => { item.num = index + 1 })
  }

  /** Close the current editor as an outside click would: commit its draft and promote a new card. */
  private commitEditing(state: SessionState): void {
    if (state.editingId === null) return
    const current = state.annotations.find(item => item.id === state.editingId)
    if (current !== undefined) {
      if (current.draft !== undefined) current.comment = cleanComment(current.draft)
      delete current.draft
      current.kind = 'saved'
    }
    state.editingId = null
  }
}
