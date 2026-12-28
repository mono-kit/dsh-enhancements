/** Browser entry: worktree panel, sidebar icon and Session environment summary row. */

import type { ComponentType } from 'react'
import { WorktreeEnvironmentRow } from './EnvironmentRow.tsx'
import { en, format, NS, zh } from './locales.ts'
import { WorktreeIcon } from './icons.tsx'
import { WorktreePanel } from './Panel.tsx'
import type { PanelNavigation } from './Panel.tsx'
import type { Translate } from './model.ts'
import { WorktreeApiClient } from './transport.ts'

interface ClientSlots {
  register(options: Record<string, unknown>, component: ComponentType<any>): () => void
  inject(slot: string, register: () => (() => void) | Iterable<() => void>): () => void
}

interface ClientLocale {
  register(namespace: string, locale: string, dictionary: Record<string, string>): () => void
  bind(namespace: string): (key: string) => string
}

interface ClientLayout {
  selectPanel(panelId: string): void
}

interface ClientWorkspaceNavigation {
  openSession(sessionId: string): void
  startSession?: (workspaceId?: string) => unknown
}

interface ClientContext {
  readonly slots: ClientSlots
  readonly locale: ClientLocale
  readonly layout: ClientLayout
  get(name: string): unknown
  effect(register: () => (() => void) | void, label?: string): () => void
}

/** Services that must be active before this Client half mounts. */
export const inject = ['slots', 'locale', 'layout', 'uiWorkspace']

/** Mount the worktree manager Client surfaces. */
export function apply(ctx: ClientContext): void {
  for (const [locale, dictionary] of Object.entries({ zh, en })) {
    ctx.effect(() => ctx.locale.register(NS, locale, dictionary), `worktree-manager: ${locale} copy`)
  }
  const bound = ctx.locale.bind(NS)
  const t: Translate = (key, values) => format(bound(key), values)
  const api = new WorktreeApiClient()
  const navigation: PanelNavigation = { focusPath: null }
  const uiWorkspace = ctx.get('uiWorkspace') as ClientWorkspaceNavigation | undefined
  const openSession = (sessionId: string): void => {
    uiWorkspace?.openSession(sessionId)
  }
  const startSession = uiWorkspace !== undefined && typeof uiWorkspace.startSession === 'function'
    ? (workspaceId?: string) => { uiWorkspace.startSession?.(workspaceId) }
    : undefined
  const openPanel = (): void => {
    ctx.layout.selectPanel('worktrees')
  }

  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: 'worktrees',
    inject: () => ({ t, api, navigation, openSession, startSession }),
  }, WorktreePanel)), 'worktree-manager: main panel')

  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: 'worktrees',
    order: 30,
    label: () => t('panel.title'),
  }, PanelIcon)), 'worktree-manager: sidebar entry')

  ctx.effect(() => ctx.slots.inject('conversation.session.panel.environment.row', () => ctx.slots.register({
    name: 'conversation.session.panel.environment.row',
    id: 'monozx.worktree',
    order: 25,
    inject: () => ({ t, api, navigation, openPanel }),
  }, WorktreeEnvironmentRow)), 'worktree-manager: session environment row')
}

function PanelIcon({ size = 16 }: { size?: number }): ReturnType<typeof WorktreeIcon> {
  return <WorktreeIcon size={size} />
}
