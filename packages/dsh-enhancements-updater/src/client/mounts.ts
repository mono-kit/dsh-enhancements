/** Client feature mount functions shared by the generated compat file. */
import type { ClientContext } from './context.ts'
import { EnhancementsHub } from './EnhancementsHub.tsx'
import { NS, dictionaries } from './locales.ts'

/**
 * Register the hub's localized copy and its cross-version shell overlay.
 * @compat-feature enhancements-hub
 */
export function mountEnhancementsHub(ctx: ClientContext): void {
  for (const [locale, dictionary] of Object.entries(dictionaries)) {
    ctx.effect(() => ctx.locale.register(NS, locale, dictionary), `dsh-enhancements-updater: ${locale} copy`)
  }
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay',
    id: 'monozx-enhancements-hub',
    inject: () => ({ ctx, t }),
  }, EnhancementsHub)), 'dsh-enhancements-updater: update hub overlay')
}
