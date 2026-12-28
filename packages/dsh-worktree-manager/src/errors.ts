/** Stable domain error shared by the Host service, HTTP routes and tools. */

export class WorktreeManagerError extends Error {
  override readonly name = 'WorktreeManagerError'

  constructor(
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
    options?: ErrorOptions,
  ) {
    super(message, options)
  }
}
