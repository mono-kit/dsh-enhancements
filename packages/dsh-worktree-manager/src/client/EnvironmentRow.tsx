/** Read-only worktree summary row for the Session environment panel. */

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { SessionWorktreeMatch } from '../types.ts'
import { WorktreeIcon } from './icons.tsx'
import type { Translate } from './model.ts'
import { statusLabel } from './model.ts'
import { panelCss } from './styles.ts'
import type { WorktreeApiClient } from './transport.ts'

export interface EnvironmentRowProps {
  t: Translate
  api: WorktreeApiClient
  sessionId: string
  navigation: { focusPath: string | null }
  openPanel: () => void
  dismissOverlay?: () => void
}

/**
 * Shows metadata for the worktree containing the Session's effective working
 * directory. It disappears outside a managed worktree and never edits metadata
 * itself; the panel is the only editor.
 */
export function WorktreeEnvironmentRow({
  t,
  api,
  sessionId,
  navigation,
  openPanel,
  dismissOverlay,
}: EnvironmentRowProps): ReactNode {
  const [match, setMatch] = useState<SessionWorktreeMatch | null>(null)
  const [requestVersion, setRequestVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api.sessionWorktree({ sessionId }, controller.signal).then(result => {
      if (controller.signal.aborted) return
      setMatch(result.ok ? result.value : null)
    }).catch(() => {
      if (!controller.signal.aborted) setMatch(null)
    })
    return () => controller.abort()
  }, [api, sessionId, requestVersion])

  useEffect(() => {
    const bump = (): void => setRequestVersion(value => value + 1)
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') bump()
    }
    window.addEventListener('focus', bump)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', bump)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    if (typeof api.subscribeInventory !== 'function') return
    return api.subscribeInventory(() => setRequestVersion(value => value + 1))
  }, [api])

  if (match === null) return null
  const row = match.worktree
  const status = row.meta.status === undefined ? '' : `${statusLabel(row.meta.status, t)}`
  const summary = row.meta.note.length > 0 ? row.meta.note : t('env.empty')
  return (
    <>
      <style>{panelCss}</style>
      <button
        type="button"
        className="wtm-env-row"
        title={row.path}
        onClick={() => {
          navigation.focusPath = row.path
          dismissOverlay?.()
          openPanel()
        }}
      >
        <span className="wtm-env-icon"><WorktreeIcon size={14} /></span>
        <span className="wtm-env-main">
          <span className="wtm-env-title">{t('env.title')}</span>
          {status.length > 0 && <span className="wtm-chip wtm-chip-status">{status}</span>}
          <span className="wtm-env-summary">{summary}</span>
        </span>
        <span className="wtm-env-link">{t('env.open')}</span>
      </button>
    </>
  )
}
