/**
 * Browser entry: mount the Subagent UI feature through the compatibility gate.
 * The Host remains usable without the optional workspace navigation service;
 * only opening a Subagent's native conversation degrades.
 */

import { runCompat } from '@monozx/dsh-compat'
import { compat } from './compat.client.ts'
import type { ClientContext } from './mount.tsx'

/** No optional service is required for the bundle to start; the gate handles them. */
export const inject: string[] = []

/** Mount the Client half through the compatibility gate. */
export function apply(ctx: ClientContext): () => void {
  return runCompat(ctx, compat)
}
