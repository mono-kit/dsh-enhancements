/** Minimal cross-version install/update overlay for the configured whitelist. */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react'
import {
  actionKey,
  dismissHub,
  executeHubAction,
  inspectManagedPlugins,
  isHubDismissed,
  pluginManagerOf,
  readRunningDshVersion,
  type HubAction,
  type HubContextLike,
} from './hub.ts'

/** Injected context and translator for the overlay. */
export interface EnhancementsHubProps {
  readonly ctx: HubContextLike
  readonly t: (key: string) => string
}

type HubView =
  | { readonly phase: 'hidden' }
  | {
      readonly phase: 'ready'
      readonly actions: readonly HubAction[]
      readonly dismissed: boolean
      readonly dshVersion: string | undefined
    }

const styles: Record<string, CSSProperties> = {
  card: {
    position: 'fixed',
    right: '24px',
    bottom: '24px',
    zIndex: 1100,
    boxSizing: 'border-box',
    width: 'min(360px, calc(100vw - 24px))',
    maxHeight: 'min(70vh, 520px)',
    overflowY: 'auto',
    padding: '12px 14px',
    border: '1px solid var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.35))',
    borderRadius: '12px',
    background: 'var(--dsw-alias-bg-layer-2, #ffffff)',
    color: 'var(--dsw-alias-label-primary, #111111)',
    boxShadow: 'var(--dsw-shadow-lv3, 0 8px 28px rgba(0, 0, 0, 0.18))',
    fontFamily: 'inherit',
    fontSize: '13px',
    lineHeight: 1.45,
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    pointerEvents: 'auto',
  },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' },
  title: { fontWeight: 600, fontSize: '13px' },
  summary: { color: 'var(--dsw-alias-label-tertiary, #666666)', fontSize: '12px' },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' },
  label: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  note: { color: 'var(--dsw-alias-label-secondary, #444444)', fontSize: '12px', overflowWrap: 'anywhere' },
  action: {
    flex: 'none',
    border: '1px solid var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.35))',
    borderRadius: '8px',
    padding: '4px 10px',
    background: 'var(--dsw-alias-bg-layer-3, rgba(127, 127, 127, 0.12))',
    color: 'inherit',
    fontFamily: 'inherit',
    fontSize: '12px',
    cursor: 'pointer',
  },
  quietAction: {
    flex: 'none',
    border: 'none',
    padding: 0,
    background: 'transparent',
    color: 'var(--dsw-alias-label-tertiary, #666666)',
    fontFamily: 'inherit',
    fontSize: '12px',
    cursor: 'pointer',
  },
}

function withCount(template: string, count: number): string {
  return template.replaceAll('{count}', String(count))
}

/**
 * Render an actionable, dismissible card when a whitelisted plugin can be
 * installed or any installed registry plugin has a compatible update. Missing
 * manager or slot capabilities simply render nothing.
 */
export function EnhancementsHub({ ctx, t }: EnhancementsHubProps): ReactElement | null {
  const [view, setView] = useState<HubView>({ phase: 'hidden' })
  const [note, setNote] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState<string | undefined>(undefined)
  const mounted = useRef(true)

  const load = useCallback(async (): Promise<void> => {
    const manager = pluginManagerOf(ctx)
    if (manager === undefined) {
      if (mounted.current) setView({ phase: 'hidden' })
      return
    }
    const dshVersion = readRunningDshVersion(ctx)
    const result = await inspectManagedPlugins(manager, dshVersion)
    if (!mounted.current) return
    if (result.actions.length === 0) {
      setView({ phase: 'hidden' })
      return
    }
    setView({
      phase: 'ready',
      actions: result.actions,
      dismissed: isHubDismissed(result.actions, dshVersion),
      dshVersion,
    })
  }, [ctx])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => { mounted.current = false }
  }, [load])

  const run = useCallback(async (action: HubAction): Promise<void> => {
    const manager = pluginManagerOf(ctx)
    if (manager === undefined || busy !== undefined) return
    setBusy(actionKey(action))
    setNote(undefined)
    const outcome = await executeHubAction(manager, action)
    if (!mounted.current) return
    setBusy(undefined)
    if (!outcome.ok) {
      setNote(t('actionFailed').replaceAll('{reason}', outcome.error ?? 'Plugin Manager request failed'))
      return
    }
    setNote(t(outcome.restartRequired ? 'actionRestart' : 'actionApplied'))
    if (outcome.restartRequired) {
      setView({ phase: 'hidden' })
      return
    }
    await load()
  }, [busy, ctx, load, t])

  const dismiss = (): void => {
    if (view.phase !== 'ready') return
    dismissHub(view.actions, view.dshVersion)
    setView({ ...view, dismissed: true })
  }

  const actions = view.phase === 'ready' && !view.dismissed ? view.actions : []
  if (actions.length === 0 && note === undefined) return null

  const missing = actions.filter(action => action.kind === 'install').length
  const updates = actions.length - missing
  const summary = [
    missing === 0 ? '' : withCount(t('missingCount'), missing),
    updates === 0 ? '' : withCount(t('updateCount'), updates),
  ].filter(part => part.length > 0).join(' · ')

  return (
    <section style={styles.card} role="region" aria-label={t('heading')}>
      <div style={styles.header}>
        <span style={styles.title}>{t('heading')}</span>
        {actions.length === 0
          ? <button type="button" style={styles.quietAction} onClick={() => { setNote(undefined) }}>{t('close')}</button>
          : <button type="button" style={styles.quietAction} onClick={dismiss}>{t('dismiss')}</button>}
      </div>
      {summary.length > 0 ? <span style={styles.summary}>{summary}</span> : null}
      {actions.map(action => {
        const key = actionKey(action)
        const working = busy === key
        const title = action.entry.titleKey === undefined ? action.entry.packageName : t(action.entry.titleKey)
        const label = action.kind === 'install'
          ? working ? t('installing') : t('install')
          : working ? t('updating') : t('updateTo').replaceAll('{version}', action.candidate.version)
        return (
          <div style={styles.row} key={key}>
            <span style={styles.label}>
              <span>{title}</span>
              {action.entry.titleKey === undefined
                ? null
                : <span style={styles.note}>{action.entry.packageName}</span>}
            </span>
            <button
              type="button"
              style={styles.action}
              disabled={busy !== undefined}
              onClick={() => { void run(action) }}
            >
              {label}
            </button>
          </div>
        )
      })}
      {note === undefined ? null : <span style={styles.note} role="status">{note}</span>}
    </section>
  )
}
