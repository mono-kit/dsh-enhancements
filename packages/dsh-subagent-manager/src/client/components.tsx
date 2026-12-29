/** Subagent Client surfaces: sidebar badge/action, composer trigger and New Subagent dialog. */

import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { format } from './locales.ts'
import type { Translate } from './locales.ts'
import { useNewSubagentDialog, useSubagentSnapshot } from './hooks.ts'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  PlusIcon,
  SubagentIcon,
} from './icons.tsx'
import type { SubagentClientStore, SubagentDialogController, NewSubagentDialogState } from './store.ts'
import { subagentCss } from './styles.ts'

/** Inactive decoration in the Session row's trailing seat. */
export function SubagentRowBadge(props: {
  readonly store: SubagentClientStore
  readonly t: Translate
  readonly sessionId?: string
}): ReactNode {
  const snapshot = useSubagentSnapshot(props.store)
  if (props.sessionId === undefined) return null
  const active = snapshot.subagents.filter(subagent =>
    subagent.coordinatorSessionId === props.sessionId && subagent.active)
  if (active.length === 0) return null
  const label = format(props.t('badge.label'), { count: active.length })
  return (
    <>
      <style>{subagentCss}</style>
      <span className="dsm-badge" title={label} aria-label={label}>
        <SubagentIcon size={12}/>
        <span>{active.length}</span>
      </span>
    </>
  )
}

/**
 * Extra SubagentRecord facts rendered inside the native Subagents row's hover
 * card. Non-Subagent children return null, so ordinary subagents keep the
 * unmodified native details.
 */
export function SubagentRowDetails(props: {
  readonly store: SubagentClientStore
  readonly t: Translate
  readonly itemId?: string
}): ReactNode {
  const snapshot = useSubagentSnapshot(props.store)
  const [busy, setBusy] = useState<'stop' | 'retry' | 'archive' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  if (props.itemId === undefined) return null
  const subagent = snapshot.subagents.find(candidate => candidate.childSessionId === props.itemId)
  if (subagent === undefined) return null
  const summary = subagent.resultSummary === undefined
    ? undefined
    : subagent.resultSummary.length > 280
      ? `${subagent.resultSummary.slice(0, 280)}…`
      : subagent.resultSummary

  const act = async (kind: 'stop' | 'retry' | 'archive'): Promise<void> => {
    setBusy(kind)
    setActionError(null)
    try {
      const result = kind === 'stop'
        ? await props.store.stopSubagent(subagent.id)
        : kind === 'retry'
          ? await props.store.retrySubagent(subagent.id)
          : await props.store.archiveSubagent(subagent.id)
      if (!result.ok) setActionError(result.error.message)
    } catch (error: unknown) {
      setActionError(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <style>{subagentCss}</style>
      <div className="dsm-details">
        <div className="dsm-details-line dsm-details-status">
          {format(props.t('details.stateLine'), { state: props.t(`state.${subagent.state}`) })}
        </div>
        <div className="dsm-details-line">
          {format(props.t('details.taskStatus'), { status: props.t(`taskState.${subagent.taskStatus}`) })}
        </div>
        <div className="dsm-details-line">
          {format(props.t('details.worktree'), { path: subagent.worktreePath ?? props.t('details.noWorktree') })}
        </div>
        <div className="dsm-details-line">
          {format(props.t('details.task'), { title: subagent.title })}
        </div>
        {subagent.taskId === null ? null : (
          <div className="dsm-details-line">
            {format(props.t('details.taskId'), { id: subagent.taskId })}
          </div>
        )}
        <div className="dsm-details-line">
          {format(props.t('details.dispatch'), { id: subagent.id })}
        </div>
        {summary === undefined || summary.length === 0 ? null : (
          <div className="dsm-details-line dsm-details-result">
            {format(props.t('details.result'), { summary })}
          </div>
        )}
        <div className="dsm-details-actions">
          {subagent.active ? (
            <button
              type="button"
              className="dsm-details-action"
              disabled={busy !== null}
              onClick={(event) => { event.stopPropagation(); void act('stop') }}
            >
              {busy === 'stop' ? props.t('details.actions.busy') : props.t('details.actions.stop')}
            </button>
          ) : null}
          {!subagent.active && (subagent.status === 'failed' || subagent.status === 'canceled') ? (
            <button
              type="button"
              className="dsm-details-action"
              disabled={busy !== null}
              onClick={(event) => { event.stopPropagation(); void act('retry') }}
            >
              {busy === 'retry' ? props.t('details.actions.busy') : props.t('details.actions.retry')}
            </button>
          ) : null}
          {!subagent.active ? (
            <button
              type="button"
              className="dsm-details-action"
              disabled={busy !== null}
              onClick={(event) => { event.stopPropagation(); void act('archive') }}
            >
              {busy === 'archive' ? props.t('details.actions.busy') : props.t('details.actions.archive')}
            </button>
          ) : null}
        </div>
        {actionError === null ? null : <div className="dsm-details-error" role="alert">{actionError}</div>}
      </div>
    </>
  )
}

/** Hover button on one Session row that opens the New Subagent dialog for that Session. */
export function SubagentStartAction(props: {
  readonly dialogs: SubagentDialogController
  readonly t: Translate
  readonly sessionId?: string
  readonly displayTitle?: string
}): ReactNode {
  if (props.sessionId === undefined) return null
  const label = props.t('action.start')
  return (
    <>
      <style>{subagentCss}</style>
      <button
        type="button"
        className="dsm-row-action"
        title={label}
        aria-label={label}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          props.dialogs.open({
            coordinatorSessionId: props.sessionId as string,
            ...(props.displayTitle === undefined || props.displayTitle.length === 0
              ? {}
              : { coordinatorTitle: props.displayTitle }),
          })
        }}
      >
        <PlusIcon size={15}/>
      </button>
    </>
  )
}

/** Compact composer toolbar entry that opens the New Subagent dialog for the current Session. */
export function SubagentComposerButton(props: {
  readonly dialogs: SubagentDialogController
  readonly t: Translate
  readonly sessionId?: string
}): ReactNode {
  if (props.sessionId === undefined) return null
  return (
    <>
      <style>{subagentCss}</style>
      <button
        type="button"
        className="dsm-composer-btn"
        title={props.t('composer.newTitle')}
        aria-label={props.t('composer.newTitle')}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          props.dialogs.open({ coordinatorSessionId: props.sessionId as string })
        }}
      >
        <PlusIcon size={14}/>
        <span>{props.t('composer.new')}</span>
      </button>
    </>
  )
}

/** Frame-wide overlay host for the single New Subagent dialog. */
export function SubagentOverlay(props: {
  readonly store: SubagentClientStore
  readonly dialogs: SubagentDialogController
  readonly t: Translate
}): ReactNode {
  const dialog = useNewSubagentDialog(props.dialogs)
  if (dialog === null) return null
  return (
    <NewSubagentDialog
      store={props.store}
      dialog={dialog}
      t={props.t}
      onClose={() => props.dialogs.close()}
    />
  )
}

/** New Subagent dialog. Exported for focused Client tests. */
export function NewSubagentDialog(props: {
  readonly store: SubagentClientStore
  readonly dialog: NewSubagentDialogState
  readonly t: Translate
  readonly onClose: () => void
}): ReactNode {
  const { store, dialog, t, onClose } = props
  const snapshot = useSubagentSnapshot(store)
  const [task, setTask] = useState('')
  const [worktree, setWorktree] = useState('')
  const [createTask, setCreateTask] = useState(true)
  const [advanced, setAdvanced] = useState(false)
  const [agentPreset, setAgentPreset] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const taskRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    taskRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  useEffect(() => {
    if (!snapshot.worktrees.some(option => option.path === worktree)) {
      setWorktree(snapshot.worktrees[0]?.path ?? '')
    }
  }, [snapshot.worktrees, worktree])

  const sessionLabel = dialog.coordinatorTitle !== undefined && dialog.coordinatorTitle.trim().length > 0
    ? dialog.coordinatorTitle.trim()
    : t('dialog.currentSession')
  const hint = !snapshot.loaded
    ? t('dialog.loading')
    : !snapshot.worktreeManagerAvailable
      ? t('dialog.worktreeUnavailable')
      : snapshot.worktrees.length === 0
        ? t('dialog.worktreeEmpty')
        : t('dialog.worktreeHint')
  const disabled = busy || task.trim().length === 0 || worktree.length === 0

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (busy || task.trim().length === 0 || worktree.length === 0) return
    setBusy(true)
    setError(null)
    const preset = agentPreset.trim()
    const result = await store.startSubagent({
      coordinatorSessionId: dialog.coordinatorSessionId,
      task: task.trim(),
      worktree,
      trackTask: createTask,
      ...(preset.length === 0 ? {} : { agentPreset: preset }),
    })
    setBusy(false)
    if (result.ok) {
      onClose()
    } else {
      setError(format(t('dialog.error'), { message: result.error.message }))
    }
  }

  return (
    <>
      <style>{subagentCss}</style>
      <div
        className="dsm-overlay"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) onClose()
        }}
      >
        <section className="dsm-dialog" role="dialog" aria-modal="true" aria-labelledby="dsm-dialog-title" aria-describedby="dsm-dialog-sub">
          <header className="dsm-dialog-head">
            <div>
              <h2 id="dsm-dialog-title">{t('dialog.title')}</h2>
              <p className="dsm-dialog-sub" id="dsm-dialog-sub">{t('dialog.subtitle')}</p>
            </div>
            <button type="button" className="dsm-icon-btn" title={t('dialog.cancel')} aria-label={t('dialog.cancel')} onClick={onClose} disabled={busy}>
              <CloseIcon/>
            </button>
          </header>
          <form className="dsm-form" onSubmit={(event) => { void submit(event) }} noValidate>
            <div className="dsm-context-row">
              <span className="dsm-context-chip">
                <SubagentIcon size={13}/>
                <strong>{t('dialog.session')}：{sessionLabel}</strong>
              </span>
            </div>

            <label className="dsm-field">
              <span className="dsm-field-label"><span>{t('dialog.taskLabel')}</span><span className="dsm-required">{t('dialog.required')}</span></span>
              <textarea
                ref={taskRef}
                className="dsm-textarea"
                rows={3}
                value={task}
                placeholder={t('dialog.taskPlaceholder')}
                onChange={(event) => setTask(event.target.value)}
                disabled={busy}
              />
            </label>

            <div className="dsm-field">
              <label className="dsm-field-label" htmlFor="dsm-worktree">
                <span>{t('dialog.worktreeLabel')}</span>
                <span className="dsm-required">{t('dialog.required')}</span>
              </label>
              <div className="dsm-select-wrap">
                <select
                  id="dsm-worktree"
                  className="dsm-select"
                  value={worktree}
                  onChange={(event) => setWorktree(event.target.value)}
                  disabled={busy || snapshot.worktrees.length === 0}
                >
                  {snapshot.worktrees.map((option) => {
                    const state = option.dirtyFiles > 0
                      ? format(t('dialog.worktreeDirty'), { count: option.dirtyFiles })
                      : t('dialog.worktreeClean')
                    return (
                      <option key={option.path} value={option.path}>
                        {format(t('dialog.worktreeOption'), {
                          branch: option.branch ?? t('dialog.detached'),
                          state,
                        })}
                      </option>
                    )
                  })}
                </select>
                <span className="dsm-select-caret" aria-hidden="true"><ChevronDownIcon size={14}/></span>
              </div>
              {worktree.length > 0 ? (
                <p className="dsm-selected-path" title={worktree}>
                  {format(t('dialog.worktreePath'), { path: worktree })}
                </p>
              ) : null}
              <p className="dsm-hint">{hint}</p>
              {snapshot.worktreeError !== undefined && snapshot.worktreeError.length > 0
                ? <p className="dsm-error" role="alert">{format(t('dialog.worktreeError'), { message: snapshot.worktreeError })}</p>
                : null}
            </div>

            <label className="dsm-check-row">
              <input
                type="checkbox"
                checked={createTask}
                onChange={(event) => setCreateTask(event.target.checked)}
                disabled={busy}
              />
              <span className="dsm-check-copy">
                <span className="dsm-check-title">{t('dialog.trackTask')}</span>
                <span className="dsm-check-note">{t('dialog.trackTaskNote')}</span>
              </span>
            </label>

            <button
              type="button"
              className="dsm-advanced"
              aria-expanded={advanced}
              onClick={() => setAdvanced(value => !value)}
            >
              <ChevronRightIcon size={14}/>
              <span>{t('dialog.advanced')}</span>
            </button>
            {advanced ? (
              <label className="dsm-field">
                <span className="dsm-field-label"><span>{t('dialog.advancedTitle')}</span></span>
                <input
                  className="dsm-input"
                  type="text"
                  value={agentPreset}
                  onChange={(event) => setAgentPreset(event.target.value)}
                  disabled={busy}
                  autoComplete="off"
                  spellCheck={false}
                />
                <span className="dsm-hint">{t('dialog.advancedHint')}</span>
              </label>
            ) : null}

            {error !== null ? <p className="dsm-error" role="alert">{error}</p> : null}
            {snapshot.error !== null && error === null ? <p className="dsm-error" role="alert">{snapshot.error}</p> : null}

            <div className="dsm-actions">
              {snapshot.error !== null && snapshot.loaded ? (
                <button type="button" className="dsm-btn dsm-btn-quiet" onClick={() => { void store.refresh() }} disabled={busy}>
                  {t('dialog.retry')}
                </button>
              ) : null}
              <span className="dsm-spacer"/>
              <button type="button" className="dsm-btn" onClick={onClose} disabled={busy}>{t('dialog.cancel')}</button>
              <button type="submit" className="dsm-btn dsm-btn-primary" disabled={disabled}>
                {busy ? t('dialog.starting') : t('dialog.start')}
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  )
}
