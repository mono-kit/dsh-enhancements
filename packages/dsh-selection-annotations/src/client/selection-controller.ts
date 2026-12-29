/**
 * Track browser text selections without touching DSH's own selection toolbar.
 * A settled mouse selection schedules one read; selectionchange handles keyboard
 * selection and dismissal. No DOM is mutated while a selection is pending.
 */

import { readAssistantSelection } from './dom.ts'
import type { AnnotationStore } from './store.ts'

const PLUS_SELECTOR = '[data-dsh-sa-plus]'

export class SelectionController {
  private frame: number | null = null
  private pointerSelecting = false
  private disposed = false

  constructor(private readonly store: AnnotationStore) {}

  start(): () => void {
    document.addEventListener('mousedown', this.onPointerDown, true)
    document.addEventListener('mouseup', this.onPointerUp, true)
    document.addEventListener('keyup', this.onKeyUp, true)
    document.addEventListener('selectionchange', this.onSelectionChange)
    window.addEventListener('mouseup', this.onPointerUp, true)
    window.addEventListener('blur', this.onWindowBlur)
    return () => { this.dispose() }
  }

  private isOwnPlus(event: Event): boolean {
    return (event.target as Element | null)?.closest?.(PLUS_SELECTOR) !== null
  }

  private readonly onPointerDown = (event: MouseEvent): void => {
    if (this.isOwnPlus(event)) return
    this.pointerSelecting = true
  }

  private readonly onPointerUp = (event: MouseEvent): void => {
    if (this.isOwnPlus(event)) {
      this.pointerSelecting = false
      return
    }
    this.pointerSelecting = false
    this.schedule()
  }

  private readonly onWindowBlur = (): void => {
    this.pointerSelecting = false
  }

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (event.shiftKey || event.key === 'Shift' || event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
      this.schedule()
    }
  }

  private readonly onSelectionChange = (): void => {
    if (!this.pointerSelecting) this.schedule()
  }

  private schedule(): void {
    if (this.disposed || this.frame !== null) return
    this.frame = window.requestAnimationFrame(() => {
      this.frame = null
      if (this.disposed) return
      this.sync()
    })
  }

  private sync(): void {
    const next = readAssistantSelection(document)
    if (next !== null) this.store.setPending(next)
    else this.store.clearPending()
  }

  private dispose(): void {
    if (this.disposed) return
    this.disposed = true
    document.removeEventListener('mousedown', this.onPointerDown, true)
    document.removeEventListener('mouseup', this.onPointerUp, true)
    document.removeEventListener('keyup', this.onKeyUp, true)
    document.removeEventListener('selectionchange', this.onSelectionChange)
    window.removeEventListener('mouseup', this.onPointerUp, true)
    window.removeEventListener('blur', this.onWindowBlur)
    if (this.frame !== null) window.cancelAnimationFrame(this.frame)
    this.frame = null
  }
}
