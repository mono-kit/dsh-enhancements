/** Worktree manager global panel: inventory, risk, metadata and guarded delete. */

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent, ReactNode, RefObject } from 'react'
import type { WorktreeListSnapshot, WorktreeMeta, WorktreeMetaRequest, WorktreeRemoveResult, WorktreeRow, WorktreeStatus } from '../types.ts'
import { CheckIcon, Chevron, ChevronDown } from './icons.tsx'
import type { Translate } from './model.ts'
import { branchName, countWorktrees, dirtyLabel, formatRelativeTime, orderedWorktrees, snapshotIsNotGit, statsLabel, statusLabel } from './model.ts'
import { panelCss } from './styles.ts'
import type { ApiResult, WorktreeApiClient } from './transport.ts'

const STATUSES: readonly WorktreeStatus[] = ['todo', 'in_progress', 'review', 'done']
const FILTERS = ['all', 'active', 'dirty', 'missing'] as const
type Filter = typeof FILTERS[number]

/** Cross-surface navigation shared by the panel and the Session environment row. */
export interface PanelNavigation {
  focusPath: string | null
}

export interface PanelProps {
  t: Translate
  api: WorktreeApiClient
  navigation: PanelNavigation
  openSession: (sessionId: string) => void
  startSession?: (workspaceId?: string) => void
}

interface DeleteDialogState {
  row: WorktreeRow
  confirmDirty: boolean
  busy: boolean
  checking: boolean
  error: string | null
}

interface ToastState {
  title: string
  detail: string
}

/**
 * Main worktree panel. Loads an all-workspaces or filtered snapshot, refreshes
 * on focus and visibility, and keeps mutations authoritative by replacing the
 * row from the API.
 */
export function WorktreePanel({ t, api, navigation, openSession, startSession }: PanelProps): ReactNode {
  const [snapshot, setSnapshot] = useState<WorktreeListSnapshot | null>(null)
  const snapshotRef = useRef<WorktreeListSnapshot | null>(null)
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [requestVersion, setRequestVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [metaErrors, setMetaErrors] = useState<Record<string, string>>({})
  const [dialog, setDialog] = useState<DeleteDialogState | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const cancelRef = useRef<HTMLButtonElement | null>(null)
  const triggerFocusRef = useRef<HTMLElement | null>(null)
  const hadDialogRef = useRef(false)
  const snapshotEpochRef = useRef(0)
  const dialogRefreshRef = useRef<AbortController | null>(null)
  const freshRef = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    const epoch = ++snapshotEpochRef.current
    const cached = snapshotRef.current
    if (cached !== null && cached.workspaceId !== workspaceId) {
      // Never show or mutate rows from another workspace under the newly
      // selected selector value.
      snapshotRef.current = null
      setSnapshot(null)
      setExpanded(new Set())
      setMetaErrors({})
      setError(null)
    }
    const first = snapshotRef.current === null
    if (first) setLoading(true)
    else setRefreshing(true)
    setError(null)
    const fresh = freshRef.current
    freshRef.current = false
    api.list({
      ...workspaceId === null ? {} : { workspaceId },
      ...fresh ? { fresh: true } : {},
    }, controller.signal).then(result => {
      if (controller.signal.aborted || epoch !== snapshotEpochRef.current) return
      if (result.ok) {
        snapshotRef.current = result.value
        setSnapshot(result.value)
        setError(null)
      } else {
        setError(result.error.message)
      }
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted && epoch === snapshotEpochRef.current) setError(cause instanceof Error ? cause.message : String(cause))
    }).finally(() => {
      if (controller.signal.aborted) return
      setLoading(false)
      setRefreshing(false)
    })
    return () => controller.abort()
  }, [api, workspaceId, requestVersion])

  useEffect(() => () => {
    dialogRefreshRef.current?.abort()
  }, [])

  useEffect(() => {
    if (typeof api.subscribeInventory !== 'function') return
    return api.subscribeInventory(() => setRequestVersion(value => value + 1))
  }, [api])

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
    if (navigation.focusPath === null) return
    const path = navigation.focusPath
    navigation.focusPath = null
    setExpanded(previous => {
      const next = new Set(previous)
      next.add(path)
      return next
    })
  }, [navigation])

  useEffect(() => {
    if (toast === null) return
    const timer = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (dialog !== null) {
      hadDialogRef.current = true
      return
    }
    if (!hadDialogRef.current) return
    hadDialogRef.current = false
    const target = triggerFocusRef.current
    triggerFocusRef.current = null
    if (target !== null && target.isConnected) target.focus()
  }, [dialog])

  const currentSnapshot = snapshot !== null && snapshot.workspaceId === workspaceId
    ? snapshot
    : null
  const counts = useMemo(() => countWorktrees(currentSnapshot?.worktrees ?? []), [currentSnapshot])
  const visible = useMemo(() => orderedWorktrees(currentSnapshot?.worktrees ?? [], filter), [currentSnapshot, filter])
  const groups = useMemo(() => {
    const map = new Map<string, { root: string; name: string; rows: WorktreeRow[] }>()
    for (const row of visible) {
      const group = map.get(row.repositoryRoot) ?? { root: row.repositoryRoot, name: row.repositoryName, rows: [] }
      group.rows.push(row)
      map.set(row.repositoryRoot, group)
    }
    return [...map.values()]
  }, [visible])

  const toggle = (path: string): void => {
    setExpanded(previous => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const replaceRow = (row: WorktreeRow): void => {
    snapshotRef.current = snapshotRef.current === null
      ? null
      : { ...snapshotRef.current, worktrees: snapshotRef.current.worktrees.map(candidate => candidate.path === row.path ? row : candidate) }
    setSnapshot(previous => previous === null ? previous : {
      ...previous,
      worktrees: previous.worktrees.map(candidate => candidate.path === row.path ? row : candidate),
    })
  }

  const mutateMeta = async (request: WorktreeMetaRequest): Promise<WorktreeMeta> => {
    const result = await api.updateMeta(request)
    if (!result.ok) {
      setMetaErrors(previous => ({ ...previous, [request.path]: result.error.message }))
      throw new Error(result.error.message)
    }
    setMetaErrors(previous => {
      if (!(request.path in previous)) return previous
      const next = { ...previous }
      delete next[request.path]
      return next
    })
    const current = snapshotRef.current?.worktrees.find(row => row.path === request.path)
    if (current !== undefined) replaceRow({ ...current, meta: result.value })
    return result.value
  }

  const beginDialogRefresh = (): { controller: AbortController; epoch: number } => {
    dialogRefreshRef.current?.abort()
    const controller = new AbortController()
    dialogRefreshRef.current = controller
    return { controller, epoch: ++snapshotEpochRef.current }
  }

  const refreshDialogSnapshot = async (controller: AbortController, epoch: number): Promise<ApiResult<WorktreeListSnapshot>> => {
    const result = await api.list({
      ...workspaceId === null ? {} : { workspaceId },
      fresh: true,
    }, controller.signal)
    if (result.ok && !controller.signal.aborted && epoch === snapshotEpochRef.current) {
      snapshotRef.current = result.value
      setSnapshot(result.value)
    }
    return result
  }

  const openDelete = async (row: WorktreeRow): Promise<void> => {
    triggerFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDialog({ row, confirmDirty: false, busy: false, checking: true, error: null })
    const { controller, epoch } = beginDialogRefresh()
    try {
      const result = await refreshDialogSnapshot(controller, epoch)
      if (controller.signal.aborted) return
      if (!result.ok) {
        setDialog(current => current === null ? current : { ...current, checking: false, error: result.error.message })
        return
      }
      const fresh = result.value.worktrees.find(candidate => candidate.path === row.path)
      if (fresh === undefined) {
        setDialog(null)
        setRequestVersion(value => value + 1)
        return
      }
      setDialog(current => current === null ? current : { ...current, row: fresh, checking: false })
    } catch (cause: unknown) {
      if (controller.signal.aborted) return
      setDialog(current => current === null ? current : { ...current, checking: false, error: cause instanceof Error ? cause.message : String(cause) })
    }
  }

  const confirmDelete = async (): Promise<void> => {
    if (dialog === null || dialog.busy || dialog.checking) return
    const current = dialog
    setDialog({ ...current, busy: true, error: null })
    let result: Awaited<ReturnType<WorktreeApiClient['remove']>>
    try {
      result = await api.remove({
        path: current.row.path,
        repositoryRoot: current.row.repositoryRoot,
        ...current.confirmDirty ? { confirmDirty: true } : {},
      })
    } catch (cause: unknown) {
      setDialog(value => value === null ? value : { ...value, busy: false, error: cause instanceof Error ? cause.message : String(cause) })
      return
    }
    if (result.ok) {
      const removed: WorktreeRemoveResult = result.value
      const label = branchName(current.row, t)
      setDialog(null)
      setToast(removed.registrationOnly
        ? { title: t('toast.cleanup'), detail: `${label} · ${t('detail.cleanup')}` }
        : { title: t('toast.deleted'), detail: t('toast.detail', { branch: label }) })
      setRequestVersion(value => value + 1)
      return
    }
    const code = result.error.code
    if (code === 'worktree-manager/occupied' || code === 'worktree-manager/reserved' || code === 'worktree-manager/dirty' || code === 'worktree-manager/locked' || code === 'worktree-manager/not-found') {
      const { controller, epoch } = beginDialogRefresh()
      try {
        const refreshed = await refreshDialogSnapshot(controller, epoch)
        if (!controller.signal.aborted && refreshed.ok) {
          const fresh = refreshed.value.worktrees.find(candidate => candidate.path === current.row.path)
          if (fresh === undefined) {
            setDialog(null)
            setRequestVersion(value => value + 1)
            return
          }
          setDialog(value => value === null ? value : { ...value, row: fresh, busy: false, error: result.error.message })
          return
        }
      } catch {
        // Fall through to the original failure below.
      }
    }
    setDialog(value => value === null ? value : { ...value, busy: false, error: result.error.message })
  }

  const showPanelError = error !== null && currentSnapshot === null
  const workspaceChoices = currentSnapshot?.workspaces ?? []
  const selectedWorkspace = workspaceId ?? 'all'

  return (
    <div className="wtm-panel">
      <style>{panelCss}</style>
      <div className="wtm-shell">
        <div className="wtm-header">
          <h1 className="wtm-title">{t('panel.title')}</h1>
          <div className="wtm-controls">
            {workspaceChoices.length > 0 && (
              <>
                <span className="wtm-label">{t('panel.workspace')}</span>
                <span className="wtm-select-shell">
                  <select
                    className="wtm-select"
                    aria-label={t('panel.workspace')}
                    value={selectedWorkspace}
                    disabled={loading || refreshing || dialog !== null}
                    onChange={(event: ChangeEvent<HTMLSelectElement>) => {
                      dialogRefreshRef.current?.abort()
                      snapshotEpochRef.current += 1
                      setDialog(current => current !== null && !current.busy ? null : current)
                      setWorkspaceId(event.target.value === 'all' ? null : event.target.value)
                      setExpanded(new Set())
                      setFilter('all')
                    }}
                  >
                    <option value="all">{t('panel.allWorkspaces')}</option>
                    {workspaceChoices.map(choice => <option key={choice.id} value={choice.id}>{choice.title}</option>)}
                  </select>
                  <span className="wtm-select-caret" aria-hidden="true"><ChevronDown /></span>
                </span>
              </>
            )}
            <button
              type="button"
              className="wtm-btn"
              disabled={loading || refreshing}
              onClick={() => {
                freshRef.current = true
                setRequestVersion(value => value + 1)
              }}
            >
              <span className={refreshing ? 'wtm-spin' : undefined} aria-hidden="true">↻</span>
              {t('panel.refresh')}
            </button>
          </div>
        </div>

        {currentSnapshot !== null && (
          <>
            <p className="wtm-stats">{statsLabel(counts, t)}</p>
            <div className="wtm-filters" role="tablist" aria-label={t('panel.title')}>
              {FILTERS.map(value => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filter === value}
                  className={`wtm-filter${filter === value ? ' is-active' : ''}`}
                  onClick={() => setFilter(value)}
                >
                  {t(`panel.filter.${value}`)}
                  {value === 'active' ? ` ${counts.active}` : value === 'dirty' ? ` ${counts.dirty}` : value === 'missing' ? ` ${counts.missing}` : ''}
                </button>
              ))}
            </div>
          </>
        )}

        {showPanelError && (
          <div className="wtm-empty">
            <h2>{t('panel.title')}</h2>
            <p>{t('panel.error', { message: error ?? '' })}</p>
            <button type="button" className="wtm-btn" onClick={() => setRequestVersion(value => value + 1)}>{t('panel.retry')}</button>
          </div>
        )}

        {!showPanelError && currentSnapshot === null && (
          <div className="wtm-list" aria-busy="true" aria-label={t('env.loading')}>
            {[0, 1, 2].map(index => (
              <div key={index} className="wtm-skeleton">
                <div className="wtm-skeleton-line is-short" />
                <div className="wtm-skeleton-line is-long" />
              </div>
            ))}
          </div>
        )}

        {currentSnapshot !== null && (
          <>
            {error !== null && <p className="wtm-inline-error">{t('panel.error', { message: error })}</p>}
            {currentSnapshot.failedRepos.length > 0 && (
              <div className="wtm-partial">
                <strong>{t('panel.partial')}</strong>
                <ul>
                  {currentSnapshot.failedRepos.map(failure => <li key={failure.root}>{failure.root} — {failure.message}</li>)}
                </ul>
              </div>
            )}

            {snapshotIsNotGit(currentSnapshot) ? (
              <div className="wtm-empty"><p>{t('panel.notGit')}</p></div>
            ) : currentSnapshot.worktrees.length === 0 ? (
              <div className="wtm-empty">
                <h2>{t('panel.empty.title')}</h2>
                <p>{t('panel.empty.body')}</p>
                {startSession !== undefined && (
                  <button type="button" className="wtm-btn" onClick={() => startSession(currentSnapshot.workspaceId ?? undefined)}>{t('panel.empty.newSession')}</button>
                )}
              </div>
            ) : visible.length === 0 ? (
              <div className="wtm-empty-slot">
                <div className="wtm-empty"><p>{t('panel.noMatches')}</p></div>
              </div>
            ) : (
              <div className="wtm-groups">
                {groups.map(group => (
                  <section key={group.root}>
                    <h2 className="wtm-group-title" title={group.root}>{group.name}</h2>
                    <div className="wtm-list">
                      {group.rows.map(row => (
                        <WorktreeRowView
                          key={row.path}
                          row={row}
                          open={expanded.has(row.path)}
                          t={t}
                          metaError={metaErrors[row.path] ?? null}
                          onToggle={() => toggle(row.path)}
                          onMeta={mutateMeta}
                          onDelete={() => { void openDelete(row) }}
                          onOpenSession={openSession}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
            <p className="wtm-muted" style={{ marginTop: 14 }}>{t('panel.generated', { time: new Date(currentSnapshot.generatedAt).toLocaleTimeString() })}</p>
          </>
        )}
      </div>

      {dialog !== null && (
        <DeleteDialog
          dialog={dialog}
          t={t}
          cancelRef={cancelRef}
          onClose={() => { if (!dialog.busy) setDialog(null) }}
          onConfirm={() => { void confirmDelete() }}
          onToggleDirty={() => setDialog(current => current === null ? current : { ...current, confirmDirty: !current.confirmDirty })}
          onOpenSession={(sessionId) => { setDialog(null); openSession(sessionId) }}
        />
      )}

      {toast !== null && (
        <div className="wtm-toast" role="status" aria-live="polite">
          <span className="wtm-toast-icon"><CheckIcon /></span>
          <div className="wtm-toast-body">
            <span className="wtm-toast-title">{toast.title}</span>
            <span className="wtm-toast-detail">{toast.detail}</span>
          </div>
          <button type="button" className="wtm-toast-close" aria-label={t('toast.close')} onClick={() => setToast(null)}>×</button>
        </div>
      )}
    </div>
  )
}

function WorktreeRowView({
  row,
  open,
  t,
  metaError,
  onToggle,
  onMeta,
  onDelete,
  onOpenSession,
}: {
  row: WorktreeRow
  open: boolean
  t: Translate
  metaError: string | null
  onToggle: () => void
  onMeta: (request: WorktreeMetaRequest) => Promise<WorktreeMeta>
  onDelete: () => void
  onOpenSession: (sessionId: string) => void
}): ReactNode {
  const active = row.holders.length > 0
  const reservation = row.reservation ?? null
  const reserved = reservation !== null && !active
  const dirty = row.dirty
  const displayName = branchName(row, t)
  const holderIds = new Set(row.holders.map(holder => holder.sessionId))
  const linkedSessions = row.sessions.filter(session => !holderIds.has(session.sessionId))
  const firstLinked = linkedSessions[0]
  const firstHolder = row.holders[0]
  const firstHolderName = firstHolder === undefined
    ? ''
    : firstHolder.title ?? shortSession(firstHolder.sessionId)
  const holderNames = row.holders
    .map(holder => holder.title ?? shortSession(holder.sessionId))
    .join(' · ')
  const relation: string[] = []
  if (row.baseBranch !== null) {
    if (row.merged === true) relation.push(t('row.merged', { branch: row.baseBranch }))
    else {
      if (row.ahead !== null && row.ahead > 0) relation.push(t('row.ahead', { n: row.ahead }))
      if (row.behind !== null && row.behind > 0) relation.push(t('row.behind', { n: row.behind }))
    }
  }
  return (
    <div className={`wtm-row${active ? ' is-in-use' : ''}`} data-worktree-path={row.path}>
      <div className="wtm-row-head" onClick={onToggle}>
        <button
          type="button"
          className="wtm-chevron"
          aria-label={t('row.expand')}
          aria-expanded={open}
          onClick={(event) => { event.stopPropagation(); onToggle() }}
        >
          <Chevron open={open} />
        </button>
        <div className="wtm-row-main">
          <div className="wtm-row-top">
            <span className="wtm-branch" title={displayName}>{displayName}</span>
            <span className={`wtm-usage ${active ? 'is-active' : reserved ? 'is-reserved' : 'is-idle'}`}>
              <span className="wtm-usage-dot" aria-hidden="true" />
              {active ? t('row.active') : reserved ? t('row.reserved') : t('row.idle')}
            </span>
            {firstHolder !== undefined && (
              <button
                type="button"
                className="wtm-holder-chip"
                title={t('row.usingHint', { sessions: holderNames, session: firstHolderName })}
                aria-label={t('row.usingHint', { sessions: holderNames, session: firstHolderName })}
                onClick={(event) => {
                  event.stopPropagation()
                  onOpenSession(firstHolder.sessionId)
                }}
              >
                <span className="wtm-holder-chip-label">{t('row.using')}</span>
                <span className="wtm-holder-chip-name">{firstHolderName}</span>
                {row.holders.length > 1 && <span className="wtm-holder-chip-more">+{row.holders.length - 1}</span>}
              </button>
            )}
            {row.locked && <span className="wtm-chip">{t('row.locked')}</span>}
            <span className={`wtm-dirty${row.missing || row.error !== null ? ' is-error' : dirty !== null && dirty.files > 0 ? ' is-warn' : ''}`}>
              {!row.missing && dirty !== null && dirty.files > 0
                ? `+${dirty.insertions} −${dirty.deletions}${dirty.untracked > 0 ? ` · ${t('row.untracked', { n: dirty.untracked })}` : ''}`
                : dirtyLabel(row, t)}
            </span>
            {row.meta.status !== undefined && (
              <span className="wtm-chip wtm-chip-status" title={t('status.manual')}>{statusLabel(row.meta.status, t)}</span>
            )}
            <span className="wtm-time">{formatRelativeTime(row.lastCommitAt, t)}</span>
          </div>
          <div className="wtm-row-sub">
            <span title={row.repositoryRoot}>{row.repositoryName}</span>
            {row.baseBranch !== null && <span>· {t('row.basedOn', { branch: row.baseBranch })}</span>}
            {relation.length > 0 && <span>· {relation.join(' · ')}</span>}
            {firstLinked !== undefined && (
              <>
                <span>·</span>
                <button
                  type="button"
                  className="wtm-link"
                  title={t('row.openSession')}
                  onClick={(event) => { event.stopPropagation(); onOpenSession(firstLinked.sessionId) }}
                >
                  {firstLinked.title ?? shortSession(firstLinked.sessionId)}
                </button>
                {linkedSessions.length > 1 && <span>+{linkedSessions.length - 1}</span>}
              </>
            )}
            {firstLinked === undefined && !active && <span>· {t('row.noSessions')}</span>}
          </div>
        </div>
      </div>
      {open && (
        <div className="wtm-detail">
          <div className="wtm-detail-grid">
            <div className="wtm-label">{t('detail.branch')}</div>
            <div className="wtm-value">
              <span>{displayName}</span>
              {row.baseBranch !== null && <span className="wtm-muted">{t('row.basedOn', { branch: row.baseBranch })}</span>}
              {relation.length > 0 && <span className="wtm-muted">{relation.join(' · ')}</span>}
            </div>
            <div className="wtm-label">{t('detail.path')}</div>
            <div className="wtm-value"><span className="wtm-path">{row.path}</span><CopyPath path={row.path} t={t} /></div>
            {row.meta.parentPath !== undefined && (
              <>
                <div className="wtm-label">{t('detail.parent')}</div>
                <div className="wtm-value"><span className="wtm-path" title={row.meta.parentPath}>{row.meta.parentPath}</span></div>
              </>
            )}
            {active && (
              <>
                <div className="wtm-label">{t('detail.holders')}</div>
                <div className="wtm-value wtm-holder-sessions">
                  {row.holders.map(holder => (
                    <button
                      key={holder.sessionId}
                      type="button"
                      className="wtm-link wtm-holder-session"
                      title={holder.sessionId}
                      onClick={() => onOpenSession(holder.sessionId)}
                    >
                      <span className="wtm-holder-live-dot" aria-hidden="true" />
                      {holder.title ?? shortSession(holder.sessionId)}
                    </button>
                  ))}
                </div>
              </>
            )}
            {(linkedSessions.length > 0 || !active) && (
              <>
                <div className="wtm-label">{active ? t('detail.otherSessions') : t('detail.sessions')}</div>
                <div className="wtm-value">
                  {linkedSessions.length === 0 && <span className="wtm-muted">{t('row.noSessions')}</span>}
                  {linkedSessions.map(session => (
                    <button key={session.sessionId} type="button" className="wtm-link" onClick={() => onOpenSession(session.sessionId)}>
                      {session.title ?? shortSession(session.sessionId)}
                    </button>
                  ))}
                </div>
              </>
            )}
            {reservation !== null && (
              <>
                <div className="wtm-label">{t('detail.reservation')}</div>
                <div className="wtm-value">
                  <span title={`${reservation.owner} · ${reservation.sessionId}`}>{reservation.label ?? reservation.owner}</span>
                  <span className="wtm-muted">{t('detail.reservedUntil', { time: formatRelativeTime(reservation.expiresAt, t) })}</span>
                </div>
              </>
            )}
            <div className="wtm-detail-divider"><span>{t('detail.userSection')}</span></div>
            <div className="wtm-label">{t('detail.status')}</div>
            <div className="wtm-value"><StatusSelect row={row} t={t} onMeta={onMeta} /></div>
            <div className="wtm-label">{t('detail.note')}</div>
            <div className="wtm-value"><NoteEditor path={row.path} note={row.meta.note} t={t} onMeta={onMeta} /></div>
          </div>
          {row.error !== null && <p className="wtm-inline-error">{row.error}</p>}
          {metaError !== null && <p className="wtm-inline-error">{t('detail.metaFailed', { message: metaError })}</p>}
          {reservation !== null && <p className="wtm-warning">{t('detail.reservedHint')}</p>}
          {row.missing ? (
            <p className="wtm-warning">{t('detail.missingWarning')}</p>
          ) : dirty !== null && dirty.files > 0 ? (
            <p className="wtm-warning">{t('detail.dirtyWarning', { files: dirty.files, insertions: dirty.insertions, deletions: dirty.deletions })}</p>
          ) : null}
          <div className="wtm-detail-actions">
            <span className="wtm-muted">{row.locked ? t('detail.lockedHint') : active ? t('detail.occupiedHint') : reservation !== null ? t('detail.reservedHint') : t('detail.noHolders')}</span>
            {!row.locked && (
              <button type="button" className="wtm-btn wtm-btn-danger" onClick={onDelete}>
                {row.missing ? t('detail.cleanup') : t('detail.delete')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CopyPath({ path, t }: { path: string; t: Translate }): ReactNode {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <button
      type="button"
      className="wtm-link"
      onClick={() => {
        void navigator.clipboard?.writeText(path).then(() => setCopied(true)).catch(() => {})
      }}
    >
      {copied ? t('detail.copied') : t('detail.copy')}
    </button>
  )
}

function StatusSelect({ row, t, onMeta }: { row: WorktreeRow; t: Translate; onMeta: (request: WorktreeMetaRequest) => Promise<WorktreeMeta> }): ReactNode {
  const [busy, setBusy] = useState(false)
  const value = row.meta.status ?? ''
  return (
    <span className="wtm-select-shell">
      <select
        className="wtm-select"
        aria-label={t('detail.status')}
        value={value}
        disabled={busy}
        onChange={(event) => {
          const next = event.target.value === '' ? null : event.target.value as WorktreeStatus
          setBusy(true)
          void onMeta({ path: row.path, status: next }).catch(() => {}).finally(() => setBusy(false))
        }}
      >
        <option value="">{t('status.placeholder')}</option>
        {STATUSES.map(status => <option key={status} value={status}>{statusLabel(status, t)}</option>)}
      </select>
      <span className="wtm-select-caret" aria-hidden="true"><ChevronDown /></span>
    </span>
  )
}

function NoteEditor({ path, note, t, onMeta }: { path: string; note: string; t: Translate; onMeta: (request: WorktreeMetaRequest) => Promise<WorktreeMeta> }): ReactNode {
  const [value, setValue] = useState(note)
  const [saving, setSaving] = useState(false)
  const [savedValue, setSavedValue] = useState(note)
  const skipSaveRef = useRef(false)
  useEffect(() => {
    setSavedValue(note)
    setValue(note)
  }, [path, note])
  const save = async (): Promise<void> => {
    if (skipSaveRef.current) {
      skipSaveRef.current = false
      return
    }
    if (saving || value === savedValue) return
    setSaving(true)
    try {
      const meta = await onMeta({ path, note: value })
      setSavedValue(meta.note)
      setValue(meta.note)
    } catch {
      // The parent exposes the error next to the editor; keep the typed value.
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="wtm-note-row">
      <input
        className="wtm-input"
        type="text"
        maxLength={500}
        value={value}
        placeholder={t('detail.notePlaceholder')}
        aria-label={t('detail.note')}
        disabled={saving}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
        onBlur={() => { void save() }}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            // Escape discards the draft. The following blur must not persist
            // the pre-render value captured by this event handler.
            skipSaveRef.current = true
            setValue(savedValue)
            event.currentTarget.blur()
          }
        }}
      />
      {saving && <span className="wtm-muted">{t('detail.saving')}</span>}
    </div>
  )
}

function DeleteDialog({
  dialog,
  t,
  cancelRef,
  onClose,
  onConfirm,
  onToggleDirty,
  onOpenSession,
}: {
  dialog: DeleteDialogState
  t: Translate
  cancelRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onConfirm: () => void
  onToggleDirty: () => void
  onOpenSession: (sessionId: string) => void
}): ReactNode {
  const modalRef = useRef<HTMLDivElement | null>(null)
  const row = dialog.row
  const hasHolders = row.holders.length > 0
  const reservation = row.reservation ?? null
  const reserved = !hasHolders && reservation !== null
  const dirty = row.dirty
  const needsDirtyConfirm = !row.missing && dirty !== null && dirty.files > 0
  const name = branchName(row, t)
  const title = hasHolders || row.locked || reserved
    ? t('dialog.occupiedTitle')
    : row.missing
      ? t('dialog.cleanupTitle', { branch: name })
      : t('dialog.deleteTitle', { branch: name })
  const disableConfirm = dialog.busy || dialog.checking || hasHolders || reserved || row.locked || (needsDirtyConfirm && !dialog.confirmDirty)

  useEffect(() => {
    cancelRef.current?.focus()
  }, [cancelRef])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        if (!dialog.busy) {
          event.preventDefault()
          onClose()
        }
        return
      }
      if (event.key !== 'Tab') return
      const modal = modalRef.current
      if (modal === null) return
      const focusables = [...modal.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )]
      if (focusables.length === 0) {
        event.preventDefault()
        return
      }
      const first = focusables[0] as HTMLElement
      const last = focusables[focusables.length - 1] as HTMLElement
      const active = document.activeElement
      if (event.shiftKey) {
        if (active === first || !modal.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !modal.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [dialog.busy, onClose])

  return (
    <div
      className="wtm-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !dialog.busy) onClose() }}
    >
      <div ref={modalRef} className="wtm-modal" role="dialog" aria-modal="true" aria-busy={dialog.checking} aria-labelledby="wtm-delete-title">
        <h2 id="wtm-delete-title">{title}</h2>
        {row.locked ? (
          <p>{t('detail.lockedHint')}</p>
        ) : hasHolders ? (
          <>
            <p>{t('detail.occupiedHint')}</p>
            <ul className="wtm-holder-list">
              {row.holders.map(holder => (
                <li key={holder.sessionId} className="wtm-holder">
                  <span>{holder.title ?? shortSession(holder.sessionId)}</span>
                  <button type="button" className="wtm-link" onClick={() => onOpenSession(holder.sessionId)}>{t('dialog.open')}</button>
                </li>
              ))}
            </ul>
            {needsDirtyConfirm && (
              <p className="wtm-warning">{t('dialog.dirtyWarning', { files: dirty.files, insertions: dirty.insertions, deletions: dirty.deletions })}</p>
            )}
          </>
        ) : reservation !== null ? (
          <p>{t('dialog.reservedBody', { branch: name, who: reservation.label ?? reservation.owner })}</p>
        ) : row.missing ? (
          <p>{t('dialog.cleanupBody', { branch: name })}</p>
        ) : (
          <>
            <p>{t('dialog.keepBranch', { branch: name })}</p>
            {needsDirtyConfirm && (
              <>
                <p className="wtm-warning">{t('dialog.dirtyWarning', { files: dirty.files, insertions: dirty.insertions, deletions: dirty.deletions })}</p>
                <label className="wtm-check">
                  <input type="checkbox" checked={dialog.confirmDirty} disabled={dialog.busy} onChange={onToggleDirty} />
                  <span>{t('dialog.confirmDirty')}</span>
                </label>
              </>
            )}
          </>
        )}
        {dialog.error !== null && (
          <p className="wtm-inline-error">
            {row.missing ? t('dialog.cleanupFailed', { message: dialog.error }) : t('dialog.failed', { message: dialog.error })}
          </p>
        )}
        <div className="wtm-modal-actions">
          <button ref={cancelRef} type="button" className="wtm-btn" disabled={dialog.busy} onClick={onClose}>
            {t('dialog.cancel')}
          </button>
          {!hasHolders && !reserved && !row.locked && (
            <button type="button" className="wtm-btn wtm-btn-danger" disabled={disableConfirm} onClick={onConfirm}>
              {dialog.busy
                ? row.missing ? t('dialog.cleaning') : t('dialog.deleting')
                : dialog.checking
                  ? t('dialog.checking')
                  : row.missing ? t('dialog.cleanup') : t('dialog.delete')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function shortSession(sessionId: string): string {
  return sessionId.length > 16 ? `${sessionId.slice(0, 16)}…` : sessionId
}
