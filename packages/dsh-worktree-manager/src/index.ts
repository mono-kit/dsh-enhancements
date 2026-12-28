/** Host entry of the worktree manager bundle. */

export { default } from './service.ts'
export { WorktreeManagerService, defaultStateDirectory } from './service.ts'
export { WorktreeManagerCore, isWithin } from './core.ts'
export { DEFAULT_RESERVATION_TTL_MS, LeaseCoordinator, MAX_RESERVATION_TTL_MS, findLinkedWorktreeRoot } from './leases.ts'
export { WorktreeManagerError } from './errors.ts'
export type * from './types.ts'
