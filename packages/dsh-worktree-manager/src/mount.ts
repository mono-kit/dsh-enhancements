/** Host feature mounted through the compatibility gate. */

import type { Context } from '@deepseek-ai/cordis'
import { WorktreeManagerService } from './service.ts'

/**
 * Register the worktree manager service on the plugin context.
 * @compat-feature worktree-manager-host
 */
export function mountWorktreeManagerHost(ctx: Context): void {
  ctx.plugin(WorktreeManagerService)
}
