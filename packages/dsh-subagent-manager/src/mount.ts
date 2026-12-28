/** Host feature mounted through the compatibility gate. */

import type { Context } from '@deepseek-ai/cordis'
import { SubagentManagerService } from './service.ts'

/**
 * Register the Subagent Host service on the plugin context.
 * @compat-feature subagent-host
 */
export function mountSubagentManagerHost(ctx: Context): void {
  ctx.plugin(SubagentManagerService)
}
