/**
 * Host entry of the Subagent bundle. Business code stays a plain Cordis Service;
 * this entry mounts it through the compatibility gate so a missing native
 * subagent or Agent service disables the feature instead of crashing the
 * whole profile.
 */

import type { Context } from '@deepseek-ai/cordis'
import { runCompat } from '@monozx/dsh-compat'
import { compat } from './compat.host.ts'

export { SubagentManagerService, HTTP_ROUTE_PREFIX, defaultSubagentManagerStateDirectory } from './service.ts'
export type {
  SubagentActivation,
  SubagentAgent,
  AgentTeamsLike,
  AgentsLike,
  SessionControllerLike,
  SubagentActivationInput,
  SubagentRuntimeLike,
  WorktreeManagerLike,
} from './service.ts'
export { SubagentManagerError } from './errors.ts'
export { SubagentRecordStore } from './store.ts'
export { buildSubagentPrompt } from './prompt.ts'
export type * from './types.ts'

/** Mount the Host half through the compatibility gate. */
export function apply(ctx: Context): () => void {
  return runCompat(ctx, compat)
}
