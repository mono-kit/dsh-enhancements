/** One structured Subagent failure with a stable code for tools and HTTP routes. */
export class SubagentManagerError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'SubagentManagerError'
  }
}
