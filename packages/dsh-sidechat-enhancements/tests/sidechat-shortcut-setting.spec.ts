/** One-shot adaptation, its settings controls, and its actionable notices. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLUGIN_ID } from '../src/types.ts';
import { noticeCenter } from '../src/client/notices/center.ts';
import {
  ADAPTED_BINDING, AUTO_ADAPT_STORAGE_KEY, readAutoAdaptPreference,
  getShortcutAdaptationSection,
  SHORTCUT_ADAPTATION_FAILED_ID, SHORTCUT_ADAPTATION_NOTICE_ID,
  SHORTCUT_ADAPTATION_UNDONE_ID, SIDECHAT_COMMAND_ID,
  writeAutoAdaptPreference, type ShortcutAdaptationController,
} from '../src/client/shortcut-adaptation/controller.ts';
import { installSidechatShortcutSetting } from '../src/client/sidechat-shortcut-setting.ts';
import type { ClientContext } from '../src/client/context.ts';

interface Binding { code: string; modifiers: string[] }
interface Row {
  id: string
  label: string
  binding: Binding | null
  modified: boolean
  issue: string | null
  conflicts: string[]
}

const BROKEN_DEFAULT: Binding = { code: 'KeyS', modifiers: ['alt', 'meta'] };
const DEFAULT_ROW: Row = {
  id: SIDECHAT_COMMAND_ID,
  label: 'Side conversation',
  binding: { ...BROKEN_DEFAULT },
  modified: false,
  issue: null,
  conflicts: [],
};

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => { values.clear(); },
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

let storage: Storage;
const pendingCleanups: (() => void)[] = [];

beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
  noticeCenter.clear();
});

afterEach(() => {
  for (const cleanup of pendingCleanups.splice(0).reverse()) cleanup();
  noticeCenter.clear();
  vi.unstubAllGlobals();
});

function normalize(binding: Binding, platform: 'macos' | 'windows' = 'macos') {
  const order = ['control', 'alt', 'shift', 'meta'];
  const modifiers = [...new Set(binding.modifiers.map(value => value === 'primary'
    ? platform === 'macos' ? 'meta' : 'control'
    : value))].sort((left, right) => order.indexOf(left) - order.indexOf(right));
  return { code: binding.code, modifiers };
}

function keycaps(binding: { code: string; modifiers: string[] } | null): string[] {
  if (binding === null) return [];
  const symbols: Record<string, string> = { control: '⌃', alt: '⌥', shift: '⇧', meta: '⌘' };
  const key = binding.code.replace(/^(Key|Digit)/u, '');
  return [...binding.modifiers.map(modifier => symbols[modifier] ?? modifier), key];
}

interface HarnessOptions {
  row?: Row
  rows?: Row[]
  platform?: 'macos' | 'windows'
  runtime?: 'web' | 'desktop'
  status?: 'loading' | 'ready' | 'unreadable'
  desiredConflicts?: string[]
  editResult?: 'write-failed'
  /** Number of startup revision races to simulate before an edit can save. */
  staleEdits?: number
}

function harness(options: HarnessOptions = {}) {
  let rows = options.rows ?? [{ ...DEFAULT_ROW, ...(options.row ?? {}) }];
  let config: { status: string; revision: string } = {
    status: options.status ?? 'ready',
    revision: 'rev-1',
  };
  const catalogListeners = new Set<() => void>();
  const configListeners = new Set<() => void>();
  const cleanups: (() => void)[] = [];
  const emitCatalog = (): void => { for (const listener of catalogListeners) listener(); };
  const emitConfig = (): void => { for (const listener of configListeners) listener(); };
  const openBundle = vi.fn();
  const warning = vi.fn();
  const edit = vi.fn(async (request: { type: string; id: string; binding?: Binding | null }, revision: string) => {
    if (options.editResult !== undefined) {
      return { status: options.editResult, snapshot: config };
    }
    if (options.staleEdits !== undefined && staleEditsLeft > 0) {
      staleEditsLeft -= 1;
      config = { status: 'ready', revision: `${revision}-raced-${staleEditsLeft}` };
      emitConfig();
      return { status: 'stale', snapshot: config };
    }
    rows = rows.map((row) => {
      if (row.id !== request.id) return row;
      if (request.type === 'reset') {
        return { ...row, binding: { ...BROKEN_DEFAULT }, modified: false, issue: null, conflicts: [] };
      }
      if (request.type === 'set') {
        const requestedId = request.id as string;
        const binding = request.binding === null || request.binding === undefined
          ? null
          : normalize(request.binding);
        return {
          ...row,
          binding: binding === null ? null : binding as Binding,
          modified: true,
          issue: null,
          conflicts: [],
        };
      }
      return row;
    });
    config = { status: 'ready', revision: `${revision}-next` };
    emitCatalog();
    emitConfig();
    return { status: 'saved', snapshot: config };
  });
  let staleEditsLeft = options.staleEdits ?? 0;

  const describeBinding = vi.fn((binding: Binding | null) => {
    const normalized = binding === null ? null : normalize(binding);
    const issue = normalized !== null && normalized.modifiers.length === 0
      ? 'modifier-required'
      : null;
    const conflicts = normalized !== null
      && normalized.code === 'Semicolon'
      && normalized.modifiers.includes('meta')
      ? [...options.desiredConflicts ?? []]
      : [];
    return {
      binding: normalized,
      keys: keycaps(normalized),
      issue,
      conflicts,
    };
  });

  const shortcuts = {
    runtime: options.runtime ?? 'web',
    platform: options.platform ?? 'macos',
    catalog: {
      getSnapshot: () => rows,
      subscribe: (listener: () => void) => { catalogListeners.add(listener); return () => { catalogListeners.delete(listener); }; },
    },
    config: {
      getSnapshot: () => config,
      subscribe: (listener: () => void) => { configListeners.add(listener); return () => { configListeners.delete(listener); }; },
    },
    fixedCatalog: {
      getSnapshot: () => [],
      subscribe: () => () => {},
    },
    describeBinding,
    edit,
  };

  const ctx = {
    shortcuts,
    locale: {
      register: () => () => {},
      bind: () => (key: string, params?: Record<string, string>) =>
        params === undefined ? key : `${key}:${JSON.stringify(params)}`,
    },
    get: (name: string) => name === 'pluginNavigation' ? { openBundle } : undefined,
    logger: { warn: warning },
    effect: (callback: () => (() => void) | void) => {
      const cleanup = callback();
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    },
  } as unknown as ClientContext;

  const api = {
    ctx,
    edit,
    describeBinding,
    openBundle,
    warning,
    emitCatalog,
    emitConfig,
    setRows: (next: Row[]) => { rows = next; emitCatalog(); },
    setConfig: (next: { status: string; revision: string }) => { config = next; emitConfig(); },
    controller: () => getShortcutAdaptationSection()?.controller as ShortcutAdaptationController,
    cleanup: () => { for (const dispose of cleanups.splice(0).reverse()) dispose(); },
  };
  pendingCleanups.push(api.cleanup);
  return api;
}

describe('official sidechat shortcut adaptation', () => {
  it('adapts the untouched default once during load and offers edit and undo', async () => {
    const h = harness();
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.edit).toHaveBeenCalledOnce(); });
    expect(h.edit).toHaveBeenCalledWith({
      type: 'set',
      id: SIDECHAT_COMMAND_ID,
      binding: ADAPTED_BINDING,
    }, 'rev-1');
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('applied'); });

    const notice = noticeCenter.getSnapshot().find(row => row.id === SHORTCUT_ADAPTATION_NOTICE_ID);
    expect(notice?.message).toBe('adaptedNotice');
    expect(notice?.actions?.map(action => action.label)).toEqual(['editAction', 'undoAction']);
    expect(notice?.dismissible).toBe(true);

    // The user resets the official value in the same page load. The plugin has
    // already finished its single attempt and must not write again.
    h.setRows([{ ...DEFAULT_ROW }]);
    await Promise.resolve();
    expect(h.edit).toHaveBeenCalledTimes(1);
    expect(h.controller().getSnapshot().phase).toBe('applied');
  });

  it('waits for readiness and the official command, then attempts only once', async () => {
    const h = harness({ status: 'loading', rows: [] });
    installSidechatShortcutSetting(h.ctx);
    expect(h.edit).not.toHaveBeenCalled();
    h.setConfig({ status: 'ready', revision: 'rev-1' });
    expect(h.edit).not.toHaveBeenCalled();
    h.setRows([{ ...DEFAULT_ROW }]);
    await vi.waitFor(() => { expect(h.edit).toHaveBeenCalledOnce(); });
    // Later preference changes during the same load are not observed again.
    h.setConfig({ status: 'ready', revision: 'rev-2' });
    h.emitCatalog();
    expect(h.edit).toHaveBeenCalledTimes(1);
  });

  it('leaves a user-selected binding, an already adapted binding, and issues alone', async () => {
    for (const row of [
      { ...DEFAULT_ROW, binding: { code: 'KeyK', modifiers: ['meta'] }, modified: true },
      { ...DEFAULT_ROW, binding: { code: 'Semicolon', modifiers: ['meta', 'shift'] } },
      { ...DEFAULT_ROW, binding: null, modified: true },
      { ...DEFAULT_ROW, issue: 'reserved' },
      { ...DEFAULT_ROW, conflicts: ['other.command'] },
    ]) {
      const h = harness({ row });
      installSidechatShortcutSetting(h.ctx);
      await Promise.resolve();
      expect(h.edit).not.toHaveBeenCalled();
      expect(noticeCenter.getSnapshot()).toEqual([]);
      h.cleanup();
    }
  });

  it('does not edit when the persisted auto-adapt switch is off', async () => {
    writeAutoAdaptPreference(false);
    const h = harness();
    installSidechatShortcutSetting(h.ctx);
    await Promise.resolve();
    expect(h.edit).not.toHaveBeenCalled();
    expect(h.controller().getSnapshot()).toMatchObject({ auto: false, phase: 'off' });
    expect(noticeCenter.getSnapshot()).toEqual([]);
  });

  it('keeps the current binding when the switch changes and persists the next-load choice', async () => {
    const h = harness();
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('applied'); });
    h.controller().setAuto(false);
    expect(h.edit).toHaveBeenCalledTimes(1);
    expect(readAutoAdaptPreference()).toBe(false);
    expect(JSON.parse(storage.getItem(AUTO_ADAPT_STORAGE_KEY) ?? '{}')).toMatchObject({ autoAdapt: false });
    expect(h.controller().getSnapshot().auto).toBe(false);
    h.setRows([{ ...DEFAULT_ROW, modified: false }]);
    expect(h.edit).toHaveBeenCalledTimes(1);
  });

  it('opens this bundle settings page and focuses the editor from the notice', async () => {
    const h = harness();
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('applied'); });
    const notice = noticeCenter.getSnapshot().find(row => row.id === SHORTCUT_ADAPTATION_NOTICE_ID);
    const editAction = notice?.actions?.find(action => action.label === 'editAction');
    expect(editAction).toBeDefined();
    editAction?.onClick();
    expect(h.openBundle).toHaveBeenCalledWith(PLUGIN_ID);
    expect(h.controller().getSnapshot().editRequest).toBe(1);
    expect(noticeCenter.getSnapshot().some(row => row.id === SHORTCUT_ADAPTATION_NOTICE_ID)).toBe(false);
  });

  it('undo turns auto-adaptation off first and restores the official default', async () => {
    const h = harness();
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('applied'); });
    const notice = noticeCenter.getSnapshot().find(row => row.id === SHORTCUT_ADAPTATION_NOTICE_ID);
    const undoAction = notice?.actions?.find(action => action.label === 'undoAction');
    expect(undoAction).toBeDefined();
    undoAction?.onClick();
    await vi.waitFor(() => { expect(h.edit).toHaveBeenCalledTimes(2); });
    expect(h.edit.mock.calls[1]?.[0]).toEqual({ type: 'reset', id: SIDECHAT_COMMAND_ID });
    expect(readAutoAdaptPreference()).toBe(false);
    expect(h.controller().getSnapshot().auto).toBe(false);
    await vi.waitFor(() => {
      expect(noticeCenter.getSnapshot().find(row => row.id === SHORTCUT_ADAPTATION_UNDONE_ID)?.message).toBe('undoDone');
    });
    // A later default binding cannot trigger a second adaptation in this load.
    h.setRows([{ ...DEFAULT_ROW, modified: false }]);
    await Promise.resolve();
    expect(h.edit).toHaveBeenCalledTimes(2);
  });

  it('lets the user search for a new key, save it, and clears the old notice', async () => {
    const h = harness();
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('applied'); });
    const controller = h.controller();
    const rejected = controller.describeCandidate({ code: 'KeyK', modifiers: [] as const });
    expect(rejected.message).toBe('modifierRequired');
    const binding = { code: 'KeyK', modifiers: ['primary', 'alt'] as const };
    expect(controller.describeCandidate(binding).message).toBeNull();
    const result = await controller.saveShortcut(binding);
    expect(result).toEqual({ ok: true });
    await vi.waitFor(() => { expect(h.edit).toHaveBeenCalledTimes(2); });
    expect(h.edit.mock.calls[1]?.[0]).toEqual({
      type: 'set', id: SIDECHAT_COMMAND_ID, binding,
    });
    expect(noticeCenter.getSnapshot().some(row => row.id === SHORTCUT_ADAPTATION_NOTICE_ID)).toBe(false);
    const cleared = await controller.clearShortcut();
    expect(cleared).toEqual({ ok: true });
    expect(h.edit).toHaveBeenCalledTimes(3);
    expect(h.edit.mock.calls[2]?.[0]).toEqual({
      type: 'set', id: SIDECHAT_COMMAND_ID, binding: null,
    });
  });

  it('explains an occupied replacement and offers the settings page', async () => {
    const h = harness({
      rows: [
        { ...DEFAULT_ROW },
        { id: 'workspace.files', label: 'Workspace files', binding: { code: 'KeyP', modifiers: ['primary', 'alt'] }, modified: false, issue: null, conflicts: [] },
      ],
      desiredConflicts: ['workspace.files'],
    });
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('failed'); });
    expect(h.edit).not.toHaveBeenCalled();
    expect(h.controller().getSnapshot().failure).toEqual({ kind: 'occupied', command: 'Workspace files' });
    const notice = noticeCenter.getSnapshot().find(row => row.id === SHORTCUT_ADAPTATION_FAILED_ID);
    expect(notice?.message).toContain('adaptFailedOccupied');
    expect(notice?.actions?.map(action => action.label)).toEqual(['openSettings']);
    expect(notice?.dismissible).toBe(true);
    notice?.actions?.[0]?.onClick();
    expect(h.openBundle).toHaveBeenCalledWith(PLUGIN_ID);
  });

  it('resolves startup revision races without touching a modified default', async () => {
    const h = harness({ staleEdits: 2 });
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('applied'); });
    expect(h.edit).toHaveBeenCalledTimes(3);
    expect(h.edit.mock.calls.map(call => call[1])).toEqual([
      'rev-1', 'rev-1-raced-1', 'rev-1-raced-1-raced-0',
    ]);
    expect(noticeCenter.getSnapshot().some(row => row.id === SHORTCUT_ADAPTATION_NOTICE_ID)).toBe(true);
  });

  it('does not retry an unsuccessful save during the same load', async () => {
    const h = harness({ editResult: 'write-failed' });
    installSidechatShortcutSetting(h.ctx);
    await vi.waitFor(() => { expect(h.controller().getSnapshot().phase).toBe('failed'); });
    expect(h.edit).toHaveBeenCalledTimes(1);
    expect(h.controller().getSnapshot().failure).toEqual({ kind: 'save-failed' });
    expect(h.warning).toHaveBeenCalled();
    h.emitCatalog();
    h.emitConfig();
    expect(h.edit).toHaveBeenCalledTimes(1);
  });

  it('is scoped to Web macOS', async () => {
    const windows = harness({ platform: 'windows' });
    installSidechatShortcutSetting(windows.ctx);
    expect(windows.edit).not.toHaveBeenCalled();
    expect(getShortcutAdaptationSection()).toBeUndefined();
    const desktop = harness({ runtime: 'desktop' });
    installSidechatShortcutSetting(desktop.ctx);
    expect(desktop.edit).not.toHaveBeenCalled();
    expect(getShortcutAdaptationSection()).toBeUndefined();
  });

  it('stops waiting and clears its notices when disposed', async () => {
    const h = harness({ status: 'loading', rows: [] });
    installSidechatShortcutSetting(h.ctx);
    h.cleanup();
    h.setConfig({ status: 'ready', revision: 'rev-1' });
    h.setRows([{ ...DEFAULT_ROW }]);
    await Promise.resolve();
    expect(h.edit).not.toHaveBeenCalled();
    expect(noticeCenter.getSnapshot()).toEqual([]);
  });
});
