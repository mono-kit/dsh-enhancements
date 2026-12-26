/** The bundle settings section exposes the switch, current key, and edit/restore controls. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { ShortcutAdaptationSection } from '../src/client/shortcut-adaptation/Panel.tsx';
import type { ShortcutAdaptationController, ShortcutAdaptationState } from '../src/client/shortcut-adaptation/controller.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function text(node: ReactTestInstance | string): string {
  if (typeof node === 'string') return node;
  return node.children.map(child => text(child)).join('');
}

function buttons(root: ReactTestRenderer): ReactTestInstance[] {
  return root.root.findAll(node => node.type === 'button');
}

const t = (key: string, params?: Record<string, string>) =>
  params === undefined ? key : `${key}:${params.command ?? ''}`;

function panelHarness(options: { binding?: { code: string; modifiers: string[] } | null; state?: Partial<ShortcutAdaptationState> } = {}) {
  const binding = options.binding === undefined
    ? { code: 'Semicolon', modifiers: ['meta', 'shift'] }
    : options.binding;
  const entry = {
    id: 'sidechat.new',
    label: 'Side conversation',
    keys: binding === null ? [] : binding.code === 'Semicolon' ? ['⇧', '⌘', ';'] : ['⌥', '⌘', 'K'],
    binding,
    modified: binding !== null,
    issue: null,
    conflicts: [],
  };
  const catalog = [entry];
  const config = { status: 'ready', revision: 'rev-1' };
  let state: ShortcutAdaptationState = {
    auto: true,
    phase: 'applied',
    failure: null,
    preferenceSaved: true,
    editRequest: 0,
    ...options.state,
  };
  const listeners = new Set<() => void>();
  const controller = {
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => state,
    consumeEditRequest: vi.fn(() => { state = { ...state, editRequest: 0 }; }),
    setAuto: vi.fn((auto: boolean) => { state = { ...state, auto }; for (const l of listeners) l(); }),
    undoAdaptation: vi.fn(async () => true),
    clearShortcut: vi.fn(async () => ({ ok: true as const })),
    saveShortcut: vi.fn(async () => ({ ok: true as const })),
    describeCandidate: vi.fn(() => ({ binding, keys: ['⇧', '⌘', ';'], message: null })),
    openSettings: vi.fn(),
    requestEdit: vi.fn(),
  } as unknown as ShortcutAdaptationController;
  const shortcuts = {
    catalog: { getSnapshot: () => catalog, subscribe: () => () => {} },
    config: { getSnapshot: () => config, subscribe: () => () => {} },
  };
  return { controller, shortcuts, setState: (next: Partial<ShortcutAdaptationState>) => { state = { ...state, ...next }; } };
}

function props(h: ReturnType<typeof panelHarness>) {
  return {
    controller: h.controller,
    shortcuts: h.shortcuts,
    t,
  } as unknown as Parameters<typeof ShortcutAdaptationSection>[0];
}

let fakeDocument: { activeElement: unknown; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> };

beforeEach(() => {
  fakeDocument = { activeElement: null, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('document', fakeDocument);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ShortcutAdaptationSection', () => {
  it('shows the effective shortcut, switches auto-adaptation, and explains the next-load choice', async () => {
    const h = panelHarness();
    let root: ReactTestRenderer | undefined;
    await act(async () => { root = create(<ShortcutAdaptationSection {...props(h)} />); });
    const body = text(root!.root);
    expect(body).toContain('sectionTitle');
    expect(body).toContain('⇧ ⌘ ;');
    expect(body).toContain('statusApplied');
    const toggle = root!.root.find(node => node.type === 'button' && node.props.role === 'switch');
    expect(toggle.props['aria-checked']).toBe(true);
    await act(async () => { toggle.props.onClick(); });
    expect(h.controller.setAuto).toHaveBeenCalledWith(false);
    await act(async () => { root!.unmount(); });
  });

  it('offers edit, remove, and restore-to-official controls when a non-official key is active', async () => {
    const h = panelHarness();
    let root: ReactTestRenderer | undefined;
    await act(async () => { root = create(<ShortcutAdaptationSection {...props(h)} />); });
    const edit = buttons(root!).find(button => text(button) === 'edit');
    expect(edit).toBeDefined();
    await act(async () => { edit!.props.onClick(); });
    expect(text(root!.root)).toContain('recordPrompt');
    const cancel = buttons(root!).find(button => text(button) === 'cancel');
    await act(async () => { cancel!.props.onClick(); });
    expect(text(root!.root)).not.toContain('recordPrompt');

    const remove = buttons(root!).find(button => text(button) === 'remove');
    await act(async () => { await remove!.props.onClick(); });
    expect(h.controller.clearShortcut).toHaveBeenCalledOnce();

    const restore = buttons(root!).find(button => text(button) === 'restore');
    expect(restore).toBeDefined();
    await act(async () => { await restore!.props.onClick(); });
    expect(h.controller.undoAdaptation).toHaveBeenCalledOnce();
    await act(async () => { root!.unmount(); });
  });

  it('does not offer restore for the official default and shows the off state', async () => {
    const h = panelHarness({
      binding: { code: 'KeyS', modifiers: ['alt', 'meta'] },
      state: { auto: false, phase: 'off' },
    });
    let root: ReactTestRenderer | undefined;
    await act(async () => { root = create(<ShortcutAdaptationSection {...props(h)} />); });
    expect(buttons(root!).some(button => text(button) === 'restore')).toBe(false);
    expect(text(root!.root)).toContain('statusOff');
    await act(async () => { root!.unmount(); });
  });

  it('surfaces the failed-adaptation reason and preference save warning', async () => {
    const h = panelHarness({
      binding: { code: 'KeyS', modifiers: ['alt', 'meta'] },
      state: {
        phase: 'failed',
        failure: { kind: 'occupied', command: 'Workspace files' },
        preferenceSaved: false,
      },
    });
    let root: ReactTestRenderer | undefined;
    await act(async () => { root = create(<ShortcutAdaptationSection {...props(h)} />); });
    const body = text(root!.root);
    expect(body).toContain('adaptFailedOccupied:Workspace files');
    expect(body).toContain('statusPreferenceUnsaved');
    await act(async () => { root!.unmount(); });
  });
});
