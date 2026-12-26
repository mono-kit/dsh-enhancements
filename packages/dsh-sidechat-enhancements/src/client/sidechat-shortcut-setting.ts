/**
 * Web macOS side-chat shortcut adaptation.
 *
 * The official Option+Command+S default is consumed by Chrome before the page
 * receives it. This feature checks once during page load, changes the shortcut
 * to Command+Shift+; when it is still the untouched broken default, then stops
 * observing and never reacts to later shortcut changes in the same page. The
 * setting switch and explicit edit/undo controls live on this bundle's Plugins
 * settings page.
 *
 * @upstream-gap sidechat-shortcut-web-macos — see upstream-ledger/sidechat-shortcut-web-macos.yaml.
 */
import type { ClientContext } from './context.ts';
import { SHORTCUT_NS, shortcutDictionaries } from './shortcut-adaptation/locales.ts';
import {
  clearShortcutAdaptationSection, setShortcutAdaptationSection,
  ShortcutAdaptationController, type Translate,
} from './shortcut-adaptation/controller.ts';

/**
 * Install the one-shot shortcut adaptation and its settings section for DSH
 * Web on macOS.
 * @compat-feature shortcut
 * @param ctx - Client root carrying the shortcut, slot, and locale services.
 */
export function installSidechatShortcutSetting(ctx: ClientContext): void {
  const shortcuts = ctx.shortcuts;
  if (shortcuts === undefined || shortcuts.runtime !== 'web' || shortcuts.platform !== 'macos') return;

  for (const [locale, dictionary] of Object.entries(shortcutDictionaries)) {
    ctx.effect(
      () => ctx.locale.register(SHORTCUT_NS, locale, dictionary),
      `dsh-sidechat-enhancements: shortcut copy ${locale}`,
    );
  }
  const t = ctx.locale.bind(SHORTCUT_NS) as Translate;
  const controller = new ShortcutAdaptationController(ctx, shortcuts, t);

  ctx.effect(() => {
    controller.start();
    return () => { controller.dispose(); };
  }, 'side-chat: one-shot Command+Shift+; shortcut adaptation');

  // The existing bundle settings page is registered through the older
  // `plugins.bundle.config` slot, which is available across the whole declared
  // DSH range. Publishing the mounted services here lets that page render the
  // section only while this Web macOS feature is actually active.
  const section = { controller, shortcuts, t };
  ctx.effect(() => {
    setShortcutAdaptationSection(section);
    return () => { clearShortcutAdaptationSection(section); };
  }, 'side-chat: shortcut adaptation settings source');
}
