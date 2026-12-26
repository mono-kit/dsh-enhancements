/** Side-chat shortcut adaptation section on this bundle's Plugins settings page. */
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { Button, ShortcutKeys, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client';
import type { ClientContext } from '../context.ts';
import {
  isOfficialDefault, SIDECHAT_COMMAND_ID,
  type ShortcutAdaptationController, type ShortcutAdaptationFailure,
  type ShortcutBinding, type Translate,
} from './controller.ts';
import css from './panel.module.css';

type Shortcuts = NonNullable<ClientContext['shortcuts']>;

/** Props injected by the mount that registered this section. */
export interface ShortcutAdaptationSectionProps {
  readonly controller: ShortcutAdaptationController;
  readonly shortcuts: Shortcuts;
  readonly t: Translate;
}

function failureText(failure: ShortcutAdaptationFailure, t: Translate): string {
  switch (failure.kind) {
    case 'occupied': return t('adaptFailedOccupied', { command: failure.command });
    case 'unavailable': return t('adaptFailedUnavailable');
    case 'save-failed': return t('adaptFailedSave');
  }
}

/**
 * Render the persistent auto-adapt switch, the effective side-chat shortcut,
 * and direct edit / remove / restore controls.
 * @param props - bundle subject plus injected shortcut services and copy.
 * @returns the section rendered on this bundle's Plugins settings page.
 */
export function ShortcutAdaptationSection({
  controller, shortcuts, t,
}: ShortcutAdaptationSectionProps): ReactElement {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const catalog = useSyncExternalStore(shortcuts.catalog.subscribe, shortcuts.catalog.getSnapshot);
  const config = useSyncExternalStore(shortcuts.config.subscribe, shortcuts.config.getSnapshot);
  const [editing, setEditing] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const headingId = useId();
  const descriptionId = useId();
  const hintId = useId();

  useEffect(() => {
    if (state.editRequest > 0) {
      setEditing(true);
      setActionError('');
      controller.consumeEditRequest();
    }
  }, [controller, state.editRequest]);

  const closeEditor = useCallback(() => { setEditing(false); setActionError(''); }, []);

  const entry = catalog.find(row => row.id === SIDECHAT_COMMAND_ID);
  const binding = entry?.binding ?? null;
  const ready = entry !== undefined && config.status === 'ready';
  const status = !state.auto
    ? t('statusOff')
    : state.phase === 'checking'
      ? t('statusChecking')
      : state.phase === 'applied'
        ? t('statusApplied')
        : state.phase === 'failed' && state.failure !== null
          ? failureText(state.failure, t)
          : null;

  const clear = async (): Promise<void> => {
    if (!ready || actionBusy) return;
    setActionBusy(true);
    setActionError('');
    const result = await controller.clearShortcut();
    setActionBusy(false);
    if (!result.ok) setActionError(result.message);
  };

  const restore = async (): Promise<void> => {
    if (actionBusy) return;
    setActionBusy(true);
    setActionError('');
    const restored = await controller.undoAdaptation();
    setActionBusy(false);
    if (!restored) setActionError(t('undoFailed'));
  };

  return (
    <section className={css.panel} aria-labelledby={headingId}>
      <div className={css.header}>
        <div className={css.headingText}>
          <h3 id={headingId} className={css.title}>{t('sectionTitle')}</h3>
          <p id={descriptionId} className={css.description}>{t('sectionDescription')}</p>
        </div>
      </div>
      <div className={css.autoBlock}>
        <div className={css.autoRow}>
          <span className={css.autoLabel}>{t('autoLabel')}</span>
          <Switch
            checked={state.auto}
            onChange={(next) => { controller.setAuto(next); }}
            label={t('autoLabel')}
            describedBy={`${descriptionId} ${hintId}`}
          />
        </div>
        <p id={hintId} className={css.hint}>{t('autoHint')}</p>
      </div>

      <div className={css.keyCard}>
        <div className={css.keyRow}>
          <span className={css.currentLabel}>{t('currentLabel')}</span>
          <div className={css.keyValue}>
            {binding === null
              ? <span className={css.unset}>{t('unset')}</span>
              : <ShortcutKeys keys={entry?.keys ?? []} className={css.keyBadge} />}
          </div>
        </div>
        {editing
          ? (
            <ShortcutRecorder
              controller={controller}
              shortcuts={shortcuts}
              t={t}
              onClose={closeEditor}
            />
          )
          : (
            <div className={css.actions}>
              <Button
                size="sm"
                variant="outline"
                disabled={!ready}
                onClick={() => { setEditing(true); setActionError(''); }}
              >
                {t('edit')}
              </Button>
              {binding !== null && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!ready || actionBusy}
                  onClick={() => { void clear(); }}
                >
                  {t('remove')}
                </Button>
              )}
            </div>
          )}
        {actionError !== '' && <p className={css.error} role="alert">{actionError}</p>}
      </div>

      {binding !== null && !isOfficialDefault(binding) && (
        <div className={css.restoreRow}>
          <div className={css.restoreCopy}>
            <Button
              size="sm"
              variant="ghost"
              disabled={!ready || actionBusy || editing}
              onClick={() => { void restore(); }}
            >
              {t('restore')}
            </Button>
            <p className={css.hint}>{t('restoreHint')}</p>
          </div>
        </div>
      )}

      {status !== null && (
        <p className={css.status} role="status" aria-live="polite">{status}</p>
      )}
      {!state.preferenceSaved && (
        <p className={css.warning} role="status">{t('statusPreferenceUnsaved')}</p>
      )}
    </section>
  );
}

interface ShortcutRecorderProps {
  readonly controller: ShortcutAdaptationController;
  readonly shortcuts: Shortcuts;
  readonly t: Translate;
  readonly onClose: () => void;
}

/**
 * Minimal inline recorder for the single side-chat command. Validation and
 * conflict checks reuse the public shortcut service so official rules still
 * decide which Web combinations are accepted.
 */
function ShortcutRecorder({ controller, shortcuts, t, onClose }: ShortcutRecorderProps): ReactElement {
  const [candidate, setCandidate] = useState<readonly string[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const recorder = useRef<HTMLButtonElement>(null);
  const visible = busy || shortcuts.config.getSnapshot().status === 'ready';

  useEffect(() => {
    const element = recorder.current;
    if (element !== null && typeof element.focus === 'function') element.focus();
  }, []);

  useEffect(() => {
    const down = (event: KeyboardEvent): void => {
      if (event.isComposing || event.keyCode === 229 || event.getModifierState('AltGraph')) return;
      if (document.activeElement !== recorder.current) return;
      if (event.code === 'Escape' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onClose();
        return;
      }
      if (/^(Control|Alt|Shift|Meta)(Left|Right)$/u.test(event.code)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (busy || event.repeat) return;

      const modifiers: ('control' | 'alt' | 'shift' | 'meta')[] = [];
      if (event.ctrlKey) modifiers.push('control');
      if (event.altKey) modifiers.push('alt');
      if (event.shiftKey) modifiers.push('shift');
      if (event.metaKey) modifiers.push('meta');
      const binding = { code: event.code, modifiers } as ShortcutBinding;
      const described = controller.describeCandidate(binding);
      setCandidate(described.keys.length === 0 ? null : described.keys);
      if (described.message !== null) {
        setMessage(described.message);
        return;
      }
      setMessage('');
      setBusy(true);
      void controller.saveShortcut(binding).then((result) => {
        setBusy(false);
        if (result.ok) {
          onClose();
          return;
        }
        setMessage(result.message);
      });
    };
    document.addEventListener('keydown', down, true);
    return () => { document.removeEventListener('keydown', down, true); };
  }, [busy, controller, onClose, shortcuts]);

  return (
    <div className={css.recorder} role="group" aria-label={t('edit')} aria-busy={busy}>
      <div className={css.recorderRow}>
        <button
          ref={recorder}
          type="button"
          className={message === '' ? css.recordButton : `${css.recordButton} ${css.recordButtonInvalid}`}
          disabled={busy || !visible}
          aria-invalid={message !== ''}
          onClick={() => { setMessage(''); setCandidate(null); }}
        >
          {candidate !== null && message === ''
            ? <ShortcutKeys keys={candidate} />
            : t('recordPrompt')}
        </button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>{t('cancel')}</Button>
      </div>
      <p className={css.hint}>{t('recordHint')}</p>
      {message !== '' && <p className={css.error} role="alert">{message}</p>}
    </div>
  );
}
