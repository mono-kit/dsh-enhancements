/**
 * Host entry of the worktree manager bundle. Business code stays a plain
 * Cordis Service; this entry mounts it through the compatibility gate so a
 * missing or reshaped DSH service disables the feature instead of crashing the
 * whole profile.
 */

import type { Context } from '@deepseek-ai/cordis'
import { runCompat } from '@monozx/dsh-compat'
import { compat } from './compat.host.ts'

export { WorktreeManagerService, defaultStateDirectory } from './service.ts'
export { WorktreeManagerCore, isWithin } from './core.ts'
export { DEFAULT_RESERVATION_TTL_MS, LeaseCoordinator, MAX_RESERVATION_TTL_MS, findLinkedWorktreeRoot } from './leases.ts'
export { WorktreeManagerError } from './errors.ts'
export type * from './types.ts'

/** Mount the Host half through the compatibility gate. */
export function apply(ctx: Context): () => void {
  return runCompat(ctx, compat)
}
