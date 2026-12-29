/** One in-flight prompt per Session across every annotation send entry point. */
export class SessionSendGate {
  private readonly active = new Set<string>()

  /** Enter the send section, or return false when this Session already has a prompt in flight. */
  tryEnter(sessionId: string): boolean {
    if (this.active.has(sessionId)) return false
    this.active.add(sessionId)
    return true
  }

  /** Release the send section once the Host accepts or rejects the prompt. */
  leave(sessionId: string): void {
    this.active.delete(sessionId)
  }
}
