/**
 * One-shot Web macOS adaptation of the official side-chat shortcut.
 *
 * The plugin checks once while its Client feature mounts, waits only for the
 * shortcut catalog/config to become readable, and attempts at most one edit.
 * It never reacts to later catalog or preference changes in the same page.
 */
import type { ClientContext } from '../context.ts';
import { PLUGIN_ID } from '../../types.ts';
import { NOTICE_PRIORITY, noticeCenter } from '../notices/center.ts';

type Shortcuts = NonNullable<ClientContext['shortcuts']>;
export type ShortcutCommandId = Extract<Parameters<Shortcuts['edit']>[0], { type: 'set' }>['id'];
export type ShortcutBinding = Parameters<Shortcuts['describeBinding']>[0] & object;
export type NormalizedShortcutBinding = NonNullable<ReturnType<Shortcuts['describeBinding']>['binding']>;
type CatalogEntry = ReturnType<Shortcuts['catalog']['getSnapshot']>[number];
type ShortcutIssue = NonNullable<CatalogEntry['issue']>;

export type Translate = (key: string, params?: Record<string, string | number>) => string;

export const SIDECHAT_COMMAND_ID = 'sidechat.new' as ShortcutCommandId;
export const ADAPTED_BINDING = { code: 'Semicolon', modifiers: ['primary', 'shift'] } as const;
export const AUTO_ADAPT_STORAGE_KEY = 'dsh-sidechat-enhancements.shortcut-auto-adapt.v1';
export const SHORTCUT_ADAPTATION_NOTICE_ID = 'monozx-sidechat-enhancements.shortcut-adaptation';
export const SHORTCUT_ADAPTATION_FAILED_ID = 'monozx-sidechat-enhancements.shortcut-adaptation-failed';
export const SHORTCUT_ADAPTATION_UNDONE_ID = 'monozx-sidechat-enhancements.shortcut-adaptation-undone';

const ADAPTATION_NOTICE_TTL_MS = 20000;
const UNDONE_NOTICE_TTL_MS = 6500;
const MAX_STALE_RETRIES = 32;
let memoryAutoAdapt = true;

/** Failure that explains why the one-shot adaptation could not be saved. */
export type ShortcutAdaptationFailure =
  | { readonly kind: 'occupied'; readonly command: string }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'save-failed' };

export interface ShortcutAdaptationState {
  /** Whether the next page load may attempt the automatic adaptation. */
  readonly auto: boolean;
  /** What this page load has done, or why it did not try. */
  readonly phase: 'checking' | 'off' | 'idle' | 'applied' | 'failed';
  readonly failure: ShortcutAdaptationFailure | null;
  /** False when the browser refused to persist the switch change. */
  readonly preferenceSaved: boolean;
  /** Incremented when a notice asks this bundle's panel to open its editor. */
  readonly editRequest: number;
}

export type ShortcutEditResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

export interface ShortcutCandidateDescription {
  readonly binding: NormalizedShortcutBinding | null;
  readonly keys: readonly string[];
  readonly message: string | null;
}

/** Services and copy needed to render the settings section. */
export interface ShortcutAdaptationSectionSource {
  readonly controller: ShortcutAdaptationController;
  readonly shortcuts: Shortcuts;
  readonly t: Translate;
}

let activeSection: ShortcutAdaptationSectionSource | undefined;
const sectionListeners = new Set<() => void>();

/** @returns the active section source, if this page mounted the shortcut feature. */
export function getShortcutAdaptationSection(): ShortcutAdaptationSectionSource | undefined {
  return activeSection;
}

/**
 * @param listener - called when the shortcut feature mounts or unmounts.
 * @returns disposer removing the listener.
 */
export function subscribeShortcutAdaptationSection(listener: () => void): () => void {
  sectionListeners.add(listener);
  return () => { sectionListeners.delete(listener); };
}

/**
 * Publish the section to the existing bundle settings page.
 * @param source - mounted shortcut services and copy, or undefined when unmounted.
 */
export function setShortcutAdaptationSection(source: ShortcutAdaptationSectionSource | undefined): void {
  activeSection = source;
  for (const listener of [...sectionListeners]) listener();
}

/**
 * Clear only the source this owner published, so an old cleanup cannot remove
 * a newer mount's section.
 * @param source - the exact source previously published by this owner.
 */
export function clearShortcutAdaptationSection(source: ShortcutAdaptationSectionSource): void {
  if (activeSection !== source) return;
  activeSection = undefined;
  for (const listener of [...sectionListeners]) listener();
}

/**
 * Read the browser-local auto-adapt preference. Missing or damaged values use
 * the recommended default (on).
 * @returns whether the next load may adapt the shortcut.
 */
export function readAutoAdaptPreference(): boolean {
  try {
    if (typeof localStorage === 'undefined') return memoryAutoAdapt;
    const raw = localStorage.getItem(AUTO_ADAPT_STORAGE_KEY);
    if (raw === null) return true;
    const parsed = JSON.parse(raw) as { autoAdapt?: unknown };
    if (typeof parsed === 'object' && parsed !== null && typeof parsed.autoAdapt === 'boolean') {
      memoryAutoAdapt = parsed.autoAdapt;
      return parsed.autoAdapt;
    }
  } catch {
    // Storage may be disabled or contain a value from an interrupted write.
  }
  return memoryAutoAdapt;
}

/**
 * Persist the preference for later page loads without changing any shortcut.
 * @param auto - whether later loads may adapt the shortcut automatically.
 * @returns whether the browser accepted the write.
 */
export function writeAutoAdaptPreference(auto: boolean): boolean {
  memoryAutoAdapt = auto;
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(AUTO_ADAPT_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, autoAdapt: auto }));
    return true;
  } catch {
    return false;
  }
}

/** Whether a normalized binding is the official macOS default that Chrome consumes. */
export function isBrokenDefault(binding: NormalizedShortcutBinding): boolean {
  return binding.code === 'KeyS' && binding.secondCode === undefined
    && binding.modifiers.length === 2
    && binding.modifiers.includes('alt') && binding.modifiers.includes('meta');
}

/** The official macOS default, used only to explain the adaptation. */
export function isOfficialDefault(binding: NormalizedShortcutBinding | null): boolean {
  return binding !== null && isBrokenDefault(binding);
}

/** Whether a normalized binding is the replacement chosen by this bundle. */
export function isAdaptedBinding(binding: NormalizedShortcutBinding | null): boolean {
  return binding !== null && binding.code === 'Semicolon' && binding.secondCode === undefined
    && binding.modifiers.length === 2
    && binding.modifiers.includes('shift') && binding.modifiers.includes('meta');
}

/**
 * Owns the one-shot check, the persisted switch, explicit edits, and the
 * one-time notices around the adaptation.
 */
export class ShortcutAdaptationController {
  private snapshot: ShortcutAdaptationState;
  private readonly listeners = new Set<() => void>();
  private started = false;
  private attempted = false;
  private stopWaiting: (() => void) | undefined;

  /**
   * @param ctx - Client root used to open this bundle's Plugins settings page.
   * @param shortcuts - public shortcut service.
   * @param t - localized copy from the shortcut-adaptation namespace.
   */
  constructor(
    private readonly ctx: ClientContext,
    private readonly shortcuts: Shortcuts,
    private readonly t: Translate,
  ) {
    this.snapshot = {
      auto: readAutoAdaptPreference(),
      phase: 'checking',
      failure: null,
      preferenceSaved: true,
      editRequest: 0,
    };
  }

  /** @returns the stable snapshot consumed by React. */
  getSnapshot = (): ShortcutAdaptationState => this.snapshot;

  /**
   * @param listener - called after each visible state change.
   * @returns disposer removing the listener.
   */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  /**
   * Begin the sole automatic attempt for this page load. Safe to call once.
   */
  start(): void {
    if (this.started) return;
    this.started = true;
    const auto = readAutoAdaptPreference();
    this.update({ auto, phase: auto ? 'checking' : 'off', failure: null });
    if (!auto) return;

    const tryOnce = (): void => {
      if (this.attempted) return;
      const config = this.shortcuts.config.getSnapshot();
      if (config.status !== 'loading' && config.status !== 'ready') {
        // The official shortcut editor owns the read error; there is nothing
        // this one-shot adaptation can safely edit.
        this.attempted = true;
        this.stopWaiting?.();
        this.stopWaiting = undefined;
        this.update({ phase: 'idle', failure: null });
        return;
      }
      if (config.status !== 'ready') return;
      const entry = this.entry();
      if (entry === undefined) return;
      this.attempted = true;
      this.stopWaiting?.();
      this.stopWaiting = undefined;
      void this.adapt(entry, config.revision);
    };
    const offCatalog = this.shortcuts.catalog.subscribe(tryOnce);
    const offConfig = this.shortcuts.config.subscribe(tryOnce);
    this.stopWaiting = () => {
      offCatalog();
      offConfig();
    };
    tryOnce();
  }

  /** Stop waiting for initial shortcut data and remove transient plugin notices. */
  dispose(): void {
    this.stopWaiting?.();
    this.stopWaiting = undefined;
    noticeCenter.dismiss(SHORTCUT_ADAPTATION_NOTICE_ID);
    noticeCenter.dismiss(SHORTCUT_ADAPTATION_FAILED_ID);
    noticeCenter.dismiss(SHORTCUT_ADAPTATION_UNDONE_ID);
    this.listeners.clear();
  }

  /**
   * Change the persisted switch. Already-applied shortcut keys stay unchanged;
   * the new value governs later page loads.
   * @param auto - requested auto-adaptation preference.
   */
  setAuto(auto: boolean): void {
    const preferenceSaved = writeAutoAdaptPreference(auto);
    const phase = this.snapshot.phase === 'off' && auto ? 'idle'
      : this.snapshot.phase === 'idle' && !auto ? 'off'
        : this.snapshot.phase;
    this.update({ auto, phase, preferenceSaved });
  }

  /**
   * Ask the bundle's settings section to focus its recorder, then open that
   * bundle's Plugins page.
   */
  requestEdit(): void {
    this.update({ editRequest: this.snapshot.editRequest + 1 });
    this.openSettings();
  }

  /** Mark a pending editor request as handled by the mounted settings section. */
  consumeEditRequest(): void {
    if (this.snapshot.editRequest !== 0) this.update({ editRequest: 0 });
  }

  /** Open this bundle's Plugins settings page without focusing a control. */
  openSettings(): void {
    const navigation = this.ctx.get('pluginNavigation') as {
      readonly openBundle?: (packageName: string) => void;
    } | undefined;
    navigation?.openBundle?.(PLUGIN_ID);
  }

  /**
   * Validate a candidate key combination without saving it.
   * @param binding - combination captured from the keyboard.
   * @returns normalized binding, keycaps, or the reason it cannot be used.
   */
  describeCandidate(binding: ShortcutBinding): ShortcutCandidateDescription {
    let described: ReturnType<Shortcuts['describeBinding']>;
    try {
      described = this.shortcuts.describeBinding(binding);
    } catch {
      return { binding: null, keys: [], message: this.t('unsupportedKey') };
    }
    if (described.issue !== null) {
      return { binding: described.binding, keys: described.keys, message: this.issueMessage(described.issue) };
    }
    const conflict = described.conflicts.find(id => id !== SIDECHAT_COMMAND_ID);
    if (conflict !== undefined) {
      return {
        binding: described.binding,
        keys: described.keys,
        message: this.t('occupied', { command: this.commandLabel(conflict) }),
      };
    }
    return { binding: described.binding, keys: described.keys, message: null };
  }

  /**
   * Save a user-selected side-chat shortcut. The user owns this edit even when
   * the value happens to equal the adapted default.
   * @param binding - candidate captured from the keyboard.
   * @returns whether the Host accepted the edit and an error copy otherwise.
   */
  async saveShortcut(binding: ShortcutBinding): Promise<ShortcutEditResult> {
    const candidate = this.describeCandidate(binding);
    if (candidate.message !== null) return { ok: false, message: candidate.message };
    const config = this.shortcuts.config.getSnapshot();
    if (config.status !== 'ready') return { ok: false, message: this.t('notReady') };
    let result: Awaited<ReturnType<Shortcuts['edit']>>;
    try {
      result = await this.shortcuts.edit({ type: 'set', id: SIDECHAT_COMMAND_ID, binding }, config.revision);
    } catch {
      return { ok: false, message: this.t('saveFailed') };
    }
    if (result.status === 'stale') return { ok: false, message: this.t('stale') };
    if (result.status !== 'saved') return { ok: false, message: this.t('saveFailed') };
    this.dismissAdaptationNotices();
    this.update({ phase: 'idle', failure: null });
    return { ok: true };
  }

  /**
   * Remove the side-chat binding explicitly chosen by the user.
   * @returns whether the Host accepted the removal.
   */
  async clearShortcut(): Promise<ShortcutEditResult> {
    const config = this.shortcuts.config.getSnapshot();
    if (config.status !== 'ready') return { ok: false, message: this.t('notReady') };
    let result: Awaited<ReturnType<Shortcuts['edit']>>;
    try {
      result = await this.shortcuts.edit({ type: 'set', id: SIDECHAT_COMMAND_ID, binding: null }, config.revision);
    } catch {
      return { ok: false, message: this.t('saveFailed') };
    }
    if (result.status === 'stale') return { ok: false, message: this.t('stale') };
    if (result.status !== 'saved') return { ok: false, message: this.t('saveFailed') };
    this.dismissAdaptationNotices();
    this.update({ phase: 'idle', failure: null });
    return { ok: true };
  }

  /**
   * Undo the adaptation at the user's request: turn auto-adaptation off first,
   * then restore the official shortcut default.
   * @returns whether the official shortcut was restored.
   */
  async undoAdaptation(): Promise<boolean> {
    this.setAuto(false);
    this.dismissAdaptationNotices();
    const config = this.shortcuts.config.getSnapshot();
    let result: Awaited<ReturnType<Shortcuts['edit']>>;
    try {
      result = await this.shortcuts.edit({ type: 'reset', id: SIDECHAT_COMMAND_ID }, config.revision);
    } catch {
      result = undefined as never;
    }
    if (result?.status === 'saved') {
      this.update({ phase: 'idle', failure: null });
      noticeCenter.notify({
        id: SHORTCUT_ADAPTATION_UNDONE_ID,
        message: this.t('undoDone'),
        tone: 'neutral',
        priority: NOTICE_PRIORITY.shortcutAdaptation,
        dismissible: true,
        ttlMs: UNDONE_NOTICE_TTL_MS,
      });
      return true;
    }
    this.update({ phase: 'idle', failure: null });
    noticeCenter.notify({
      id: SHORTCUT_ADAPTATION_UNDONE_ID,
      message: this.t('undoFailed'),
      tone: 'error',
      priority: NOTICE_PRIORITY.shortcutAdaptation,
      dismissible: true,
      ttlMs: 0,
      action: {
        label: this.t('openSettings'),
        onClick: () => {
          noticeCenter.dismiss(SHORTCUT_ADAPTATION_UNDONE_ID);
          this.openSettings();
        },
      },
    });
    return false;
  }

  private update(patch: Partial<ShortcutAdaptationState>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of [...this.listeners]) listener();
  }

  private entry(): CatalogEntry | undefined {
    return this.shortcuts.catalog.getSnapshot().find(row => row.id === SIDECHAT_COMMAND_ID);
  }

  private commandLabel(id: ShortcutCommandId): string {
    const editable = this.shortcuts.catalog.getSnapshot().find(row => row.id === id);
    if (editable !== undefined) return editable.label;
    const fixed = this.shortcuts.fixedCatalog?.getSnapshot?.().find(row => row.id === id);
    return fixed?.label ?? id;
  }

  private issueMessage(issue: ShortcutIssue): string {
    switch (issue) {
      case 'modifier-required': return this.t('modifierRequired');
      case 'reserved': return this.t('reserved');
      case 'unsupported-key': return this.t('unsupportedKey');
      case 'unsupported-browser': return this.t('unsupportedBrowser');
      default: return this.t('unsupportedKey');
    }
  }

  private async adapt(entry: CatalogEntry, revision: Parameters<Shortcuts['edit']>[1]): Promise<void> {
    const eligible = (row: CatalogEntry | undefined): row is CatalogEntry => row !== undefined
      && !row.modified && row.issue === null && row.conflicts.length === 0
      && row.binding !== null && isBrokenDefault(row.binding);
    if (!eligible(entry)) {
      this.update({ phase: 'idle', failure: null });
      return;
    }
    const desired = this.describeCandidate(ADAPTED_BINDING);
    if (desired.binding === null || desired.message !== null) {
      const conflict = this.shortcuts.describeBinding(ADAPTED_BINDING).conflicts
        .find(id => id !== SIDECHAT_COMMAND_ID);
      const failure: ShortcutAdaptationFailure = conflict === undefined
        ? { kind: 'unavailable' }
        : { kind: 'occupied', command: this.commandLabel(conflict) };
      this.fail(failure);
      return;
    }
    let attemptRevision = revision;
    for (let attempt = 0; attempt <= MAX_STALE_RETRIES; attempt += 1) {
      let result: Awaited<ReturnType<Shortcuts['edit']>>;
      try {
        result = await this.shortcuts.edit({
          type: 'set',
          id: SIDECHAT_COMMAND_ID,
          binding: ADAPTED_BINDING,
        }, attemptRevision);
      } catch (error) {
        this.ctx.logger.warn(`dsh-sidechat-enhancements: shortcut edit failed (${String(error)})`);
        this.fail({ kind: 'save-failed' });
        return;
      }
      if (result.status === 'saved') {
        this.update({ phase: 'applied', failure: null });
        this.showAdaptedNotice();
        return;
      }
      if (result.status === 'stale') {
        // Other plugins register their commands while this bundle starts, and
        // each registration rotates the shortcut revision. Resolve that
        // startup race only while the official default is still untouched;
        // a user edit or any later change ends the attempt immediately.
        const currentConfig = this.shortcuts.config.getSnapshot();
        const current = this.entry();
        if (currentConfig.status !== 'ready' || !eligible(current)) {
          this.update({ phase: 'idle', failure: null });
          return;
        }
        attemptRevision = currentConfig.revision;
        await new Promise<void>(resolve => { setTimeout(resolve, 0); });
        continue;
      }
      this.ctx.logger.warn(`dsh-sidechat-enhancements: could not change the Side conversation shortcut (${result.status})`);
      this.fail({ kind: 'save-failed' });
      return;
    }
    this.ctx.logger.warn('dsh-sidechat-enhancements: shortcut adaptation kept conflicting with startup revisions');
    this.fail({ kind: 'save-failed' });
  }

  private fail(failure: ShortcutAdaptationFailure): void {
    this.update({ phase: 'failed', failure });
    const message = failure.kind === 'occupied'
      ? this.t('adaptFailedOccupied', { command: failure.command })
      : failure.kind === 'unavailable'
        ? this.t('adaptFailedUnavailable')
        : this.t('adaptFailedSave');
    const actions = this.openSettingsAvailable() ? [{
      label: this.t('openSettings'),
      onClick: () => {
        noticeCenter.dismiss(SHORTCUT_ADAPTATION_FAILED_ID);
        this.openSettings();
      },
    }] : undefined;
    noticeCenter.notify({
      id: SHORTCUT_ADAPTATION_FAILED_ID,
      message,
      tone: 'warning',
      priority: NOTICE_PRIORITY.shortcutAdaptation,
      dismissible: true,
      ttlMs: 0,
      ...(actions === undefined ? {} : { actions }),
    });
  }

  private showAdaptedNotice(): void {
    const actions = [{
      label: this.t('undoAction'),
      onClick: () => {
        noticeCenter.dismiss(SHORTCUT_ADAPTATION_NOTICE_ID);
        void this.undoAdaptation();
      },
    }];
    if (this.openSettingsAvailable()) {
      actions.unshift({
        label: this.t('editAction'),
        onClick: () => {
          noticeCenter.dismiss(SHORTCUT_ADAPTATION_NOTICE_ID);
          this.requestEdit();
        },
      });
    }
    noticeCenter.notify({
      id: SHORTCUT_ADAPTATION_NOTICE_ID,
      message: this.t('adaptedNotice'),
      tone: 'neutral',
      priority: NOTICE_PRIORITY.shortcutAdaptation,
      dismissible: true,
      ttlMs: ADAPTATION_NOTICE_TTL_MS,
      actions,
    });
  }

  private dismissAdaptationNotices(): void {
    noticeCenter.dismiss(SHORTCUT_ADAPTATION_NOTICE_ID);
    noticeCenter.dismiss(SHORTCUT_ADAPTATION_FAILED_ID);
  }

  private openSettingsAvailable(): boolean {
    const navigation = this.ctx.get('pluginNavigation') as {
      readonly openBundle?: (packageName: string) => void;
    } | undefined;
    return typeof navigation?.openBundle === 'function';
  }
}
