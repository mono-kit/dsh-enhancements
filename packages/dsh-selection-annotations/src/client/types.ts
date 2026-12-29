/** Shared Client-side contracts for the overlay and composer dock. */

import type { AnnotationStore } from './store.ts'

/** Stable action face injected into both slot components. */
export interface AnnotationActions {
  /** Turn the pending selection into a new annotation and open its editor. */
  startFromPending(): string | null
  /** Commit a new annotation as a composer card (no message is sent). */
  add(sessionId: string, id: string, comment: string): void
  /** Commit edits to a saved annotation without sending. */
  save(sessionId: string, id: string, comment: string): void
  /** Remember uncommitted editor text without closing or mutating the saved comment. */
  setDraftComment(sessionId: string, id: string, comment: string): void
  /** Commit editor text for an outgoing message while keeping the editor mounted for failure feedback. */
  stageForSend(sessionId: string, id: string, comment: string): boolean
  /** Close the editor, discarding a never-added annotation. */
  cancel(sessionId: string): void
  /** Delete an annotation and its marker. */
  remove(sessionId: string, id: string): void
  /** Open a saved annotation in its composer card editor. */
  edit(sessionId: string, id: string): void
  /** Open a saved annotation's editor immediately when its numbered badge is clicked. */
  openEditor(sessionId: string, id: string): void
  /** Send every saved annotation for this Session as one message (the checkmark shortcut). */
  sendAll(sessionId: string): Promise<void>
  /** Send the composed prompt (structured annotations + typed draft) through the Session conversation scope. */
  sendComposer(sessionId: string, text: string): Promise<void>
}

/** The composer's public input actions used by the tray. */
export interface ComposerInputActions {
  /** Replace the plain-text draft synchronously through the native editor. */
  setDraft(text: string): void
}

/** Injected into `shell.overlay` and `conversation.input.overlay`. */
export interface AnnotationInjected {
  readonly store: AnnotationStore
  readonly actions: AnnotationActions
}
