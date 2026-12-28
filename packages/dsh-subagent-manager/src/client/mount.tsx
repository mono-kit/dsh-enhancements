/** Browser feature: Subagent facts on native Subagents rows, sidebar badge/action, composer trigger and New Subagent dialog. @upstream-gap subagent-panel-enhancements */

import type { ComponentType, ReactNode } from 'react'
import { SubagentComposerButton, SubagentOverlay, SubagentRowBadge, SubagentStartAction, SubagentRowDetails } from './components.tsx'
import { en, format, NS, zh } from './locales.ts'
import type { Translate } from './locales.ts'
import { SubagentClientStore, SubagentDialogController } from './store.ts'
import { SubagentApiClient } from './transport.ts'

export interface ClientSlots {
  register(options: Record<string, unknown>, component: ComponentType<any>): () => void
  inject(slot: string, register: () => (() => void) | Iterable<() => void>): () => void
}

export interface ClientLocale {
  register(namespace: string, locale: string, dictionary: Record<string, string>): () => void
  bind(namespace: string): (key: string) => string
}

export interface ClientContext {
  readonly slots: ClientSlots
  readonly locale: ClientLocale
  get(name: string): unknown
  effect(register: () => (() => void) | void, label?: string): () => void
}

/**
 * Mount the Subagent Client surfaces. `slots` and `locale` are required by the
 * compat manifest; `uiWorkspace` is optional. Subagent-specific facts attach to
 * native Subagents rows instead of creating a second subagent list.
 * @compat-feature subagent-ui
 */
export function mountSubagentManagerUi(ctx: ClientContext): void {
  for (const [locale, dictionary] of Object.entries({ zh, en })) {
    ctx.effect(() => ctx.locale.register(NS, locale, dictionary), `subagent: ${locale} copy`)
  }
  const bound = ctx.locale.bind(NS)
  const t: Translate = (key, values) => format(bound(key), values)
  const store = new SubagentClientStore(new SubagentApiClient())
  const dialogs = new SubagentDialogController()

  ctx.effect(() => () => store.dispose(), 'subagent: client store')

  // Native Subagents already lists every child Session, Subagents included.
  // Attach SubagentRecord facts to that one list instead of adding a second
  // Subagents activity that would duplicate the same rows.
  ctx.effect(() => ctx.slots.inject('conversation.session.panel.activity.item.details', () => ctx.slots.register({
    name: 'conversation.session.panel.activity.item.details',
    key: 'subagents',
    inject: (): { store: SubagentClientStore; t: Translate } => ({ store, t }),
  }, SubagentRowDetails)), 'subagent: native Subagents row details')

  ctx.effect(() => ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
    name: 'sidebar.session.row.trailing',
    id: 'monozx.subagent.count',
    order: 50,
    inject: (): { store: SubagentClientStore; t: Translate } => ({ store, t }),
  }, SubagentRowBadge)), 'subagent: Session row badge')

  ctx.effect(() => ctx.slots.inject('sidebar.workspaces.session.row.action', () => ctx.slots.register({
    name: 'sidebar.workspaces.session.row.action',
    id: 'monozx.subagent.start',
    order: 300,
    inject: (): { dialogs: SubagentDialogController; t: Translate } => ({ dialogs, t }),
  }, SubagentStartAction)), 'subagent: Session row start action')

  ctx.effect(() => ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'monozx.subagent.new',
    order: 50,
    inject: (): { dialogs: SubagentDialogController; t: Translate } => ({ dialogs, t }),
  }, SubagentComposerButton)), 'subagent: composer trigger')

  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay',
    id: 'monozx.subagent.new',
    order: 200,
    inject: (): { store: SubagentClientStore; dialogs: SubagentDialogController; t: Translate } => ({ store, dialogs, t }),
  }, SubagentOverlay)), 'subagent: New Subagent dialog')
}
