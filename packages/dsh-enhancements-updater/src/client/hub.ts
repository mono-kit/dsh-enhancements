/**
 * Installation and update checks for installed user plugins. Whitelisted
 * repository plugins use this repository's line-tag policy; all other
 * installed registry plugins use DSH's generic listVersions decision.
 * This file uses only narrow structural faces of the Plugin Manager Remote;
 * the overlay treats every capability as optional.
 */
import { PLUGIN_ID } from '../types.ts'

/** One plugin that uses this repository's line-tag policy. */
export interface ManagedPlugin {
  /** npm package name and DSH bundle name. */
  readonly packageName: string
  /** Install spec template; `{line}` becomes the running DSH major.minor. */
  readonly installSpec: string
  /** Locale key of the display title; absent for generic installed plugins. */
  readonly titleKey?: string
}

/** The whitelist: these plugins get first-install actions and line-tag updates. */
export const MANAGED_PLUGINS: readonly ManagedPlugin[] = [
  {
    packageName: '@monozx/dsh-sidechat-enhancements',
    installSpec: '@monozx/dsh-sidechat-enhancements@dsh-{line}',
    titleKey: 'sidechatTitle',
  },
]

/** Structural Context face needed by the hub. */
export interface HubContextLike {
  get(name: string): unknown
}

/** One failure reported by the Plugin Manager Remote. */
export interface RemoteProblem {
  readonly code?: string
  readonly message?: string
  readonly diagnostic?: string
}

/** The Remote's success/failure envelope. */
export interface RemoteAnswer<T> {
  readonly ok: boolean
  readonly value?: T
  readonly error?: RemoteProblem
}

/** The bundle fields the hub reads from `listBundles`. */
export interface BundleSummary {
  readonly name: string
  readonly installed?: boolean
  readonly availability?: string
  readonly version?: string
  readonly update?: string
}

/** One release returned by `listVersions`. */
export interface VersionSummary {
  readonly version: string
  readonly bundle?: boolean
  readonly deprecated?: string
  readonly prerelease?: boolean
  readonly incompatible?: unknown
}

/** The version list returned by `listVersions`. */
export interface VersionListing {
  readonly status?: string
  readonly registry?: string
  readonly versions?: readonly VersionSummary[]
}

/** The change summary returned by installation and update operations. */
export interface ChangeSummary {
  readonly application?: string
  readonly error?: RemoteProblem
}

/** The version-bearing fields returned by `inspect`. */
export interface InspectSummary {
  readonly status?: string
  readonly name?: string
  readonly version?: string
}

/** The value returned by `updateBundle`. */
export interface UpdateSummary {
  readonly step?: string
  readonly result?: ChangeSummary
}

/** The narrow Plugin Manager Remote face the hub uses. */
export interface PluginManagerLike {
  readonly listBundles: (options?: Record<string, never>) => Promise<RemoteAnswer<readonly BundleSummary[]>>
  readonly inspect?: (spec: string, options?: Record<string, never>) => Promise<RemoteAnswer<InspectSummary>>
  readonly listVersions?: (name: string, options?: Record<string, never>) => Promise<RemoteAnswer<VersionListing>>
  readonly installBundle?: (spec: string, options?: Record<string, never>) => Promise<RemoteAnswer<ChangeSummary>>
  readonly updateBundle?: (name: string, version: string, options?: { readonly registry?: string }) => Promise<RemoteAnswer<UpdateSummary>>
}

/** A missing whitelisted plugin that can be installed through DSH. */
export interface InstallAction {
  readonly kind: 'install'
  readonly entry: ManagedPlugin
  readonly spec: string
}

/** An installed plugin with a compatible newer release. */
export interface UpdateAction {
  readonly kind: 'update'
  readonly entry: ManagedPlugin
  readonly installedVersion?: string
  readonly candidate: { readonly version: string; readonly registry?: string }
}

/** One action the minimal overlay can offer. */
export type HubAction = InstallAction | UpdateAction

/** Result of inspecting all installed user plugins against the current profile. */
export interface HubInspection {
  readonly actions: readonly HubAction[]
  readonly problem?: string
}

/** Result of executing one install or update action. */
export interface HubActionResult {
  readonly ok: boolean
  readonly restartRequired: boolean
  readonly error?: string
}

/** Minimal storage face used for dismissal persistence. */
export interface HubStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Minimal registry response face used to resolve a package's DSH-line tag. */
export interface PackumentResponse {
  readonly ok: boolean
  readonly status?: number
  json(): Promise<unknown>
}

/** Minimal fetch face for the registry lookup. */
export type PackumentFetch = (
  url: string,
  init?: { readonly headers?: { readonly accept?: string }; readonly signal?: AbortSignal },
) => Promise<PackumentResponse>

const HUB_DISMISSAL_KEY = 'dsh-enhancements-updater:hub-dismissal'
const REGISTRY = 'https://registry.npmjs.org'

function defaultStorage(): HubStorage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

/** Read a readable error from a remote failure, a thrown value or a string. */
export function failureText(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim().length > 0) return error.trim()
  if (error instanceof Error && error.message.trim().length > 0) return error.message.trim()
  if (error !== null && typeof error === 'object') {
    const value = error as RemoteProblem
    for (const candidate of [value.diagnostic, value.message, value.code]) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) return candidate.trim()
    }
  }
  return fallback
}

/** Read the Plugin Manager Remote from the context without a hard dependency. */
export function pluginManagerOf(ctx: HubContextLike): PluginManagerLike | undefined {
  try {
    const read = ctx.get.bind(ctx) as (name: string) => unknown
    // DSH 0.3 names the Remote `remote.pluginManager`; 0.4 uses the colon
    // spelling. Try both so the same minimal hub can act on either runtime.
    for (const name of ['remote:pluginManager', 'remote.pluginManager']) {
      const candidate = read(name)
      if (candidate === null || typeof candidate !== 'object') continue
      const manager = candidate as Partial<PluginManagerLike>
      if (typeof manager.listBundles === 'function') return manager as PluginManagerLike
    }
    return undefined
  } catch {
    return undefined
  }
}

/** Read the running DSH release when the Client module system advertises it. */
export function readRunningDshVersion(ctx: HubContextLike): string | undefined {
  try {
    const read = ctx.get.bind(ctx) as (name: string) => unknown
    const modules = read('modules') as {
      readonly manifest?: { readonly release?: { readonly version?: unknown } }
    } | undefined
    const fromModules = modules?.manifest?.release?.version
    if (typeof fromModules === 'string' && fromModules.trim().length > 0) return fromModules.trim()
    // DSH's Client module service does not publicly expose `manifest` in every
    // release, but both its Web clients publish the same release identity on
    // the boot graph injected as `window.__DSH_BOOT__`.
    const boot = (globalThis as {
      readonly __DSH_BOOT__?: { readonly release?: { readonly version?: unknown } }
    }).__DSH_BOOT__
    const fromBoot = boot?.release?.version
    return typeof fromBoot === 'string' && fromBoot.trim().length > 0 ? fromBoot.trim() : undefined
  } catch {
    return undefined
  }
}

/** Reduce a DSH version such as `0.3.0-rc.2` to the line `0.3`. */
export function dshLine(version: string | undefined): string | undefined {
  if (version === undefined) return undefined
  const match = /^v?(\d+)\.(\d+)\./u.exec(version.trim())
  return match === null ? undefined : `${Number(match[1])}.${Number(match[2])}`
}

/** Resolve one whitelist entry's install spec for the running DSH line. */
export function installSpecFor(entry: ManagedPlugin, dshVersion: string | undefined): string | undefined {
  if (!entry.installSpec.includes('{line}')) return entry.installSpec
  const line = dshLine(dshVersion)
  return line === undefined ? undefined : entry.installSpec.replaceAll('{line}', line)
}

/** Read one package's npm dist-tag value, such as `dsh-0.3` -> `0.3.4`. */
export async function resolveDistTagVersion(
  packageName: string,
  tag: string,
  fetchImpl: PackumentFetch | undefined = globalThis.fetch as unknown as PackumentFetch | undefined,
): Promise<string | undefined> {
  if (typeof fetchImpl !== 'function' || packageName.trim() === '' || tag.trim() === '') return undefined
  const encoded = packageName.startsWith('@')
    ? `@${encodeURIComponent(packageName.slice(1))}`
    : encodeURIComponent(packageName)
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort() }, 10_000)
  try {
    const response = await fetchImpl(`${REGISTRY}/${encoded}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return undefined
    const document = await response.json() as { readonly 'dist-tags'?: Record<string, unknown> }
    const version = document['dist-tags']?.[tag]
    return typeof version === 'string' && version.trim().length > 0 ? version.trim() : undefined
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

function usableRelease(version: VersionSummary): boolean {
  if (version.bundle !== true || version.incompatible !== undefined) return false
  if (typeof version.deprecated === 'string' && version.deprecated.trim().length > 0) return false
  return version.prerelease !== true && !version.version.includes('-')
}

/**
 * Pick the newest stable, compatible, non-deprecated bundle release from DSH's
 * own `listVersions` answer. DSH has already evaluated each candidate's
 * `engines.dsh`, so this hub never interprets compatibility ranges itself.
 */
export function pickUpdateCandidate(listing: VersionListing | undefined): UpdateAction['candidate'] | undefined {
  if (listing === undefined) return undefined
  if (listing.status !== undefined && listing.status !== 'listed') return undefined
  if (!Array.isArray(listing.versions)) return undefined
  const match = listing.versions.find(usableRelease)
  if (match === undefined) return undefined
  return {
    version: match.version,
    ...listing.registry === undefined ? {} : { registry: listing.registry },
  }
}

/**
 * Inspect every installed registry plugin from DSH's user profile.
 * Whitelisted entries use this repository's line-tag policy for both first
 * installs and updates. Other installed plugins use DSH's own generic
 * `listVersions` compatibility decision. Uninstalled unknown plugins are not
 * discoverable and are left to DSH's native Plugins page.
 */
export async function inspectManagedPlugins(
  manager: PluginManagerLike,
  dshVersion: string | undefined,
  entries: readonly ManagedPlugin[] = MANAGED_PLUGINS,
  resolveLineVersion: (packageName: string, tag: string) => Promise<string | undefined> = resolveDistTagVersion,
): Promise<HubInspection> {
  let listed: RemoteAnswer<readonly BundleSummary[]>
  try {
    listed = await manager.listBundles({})
  } catch (error) {
    return { actions: [], problem: failureText(error, 'Could not read installed bundles') }
  }
  if (!listed.ok) {
    return { actions: [], problem: failureText(listed.error, 'Could not read installed bundles') }
  }
  const bundles = Array.isArray(listed.value) ? listed.value : []
  const byName = new Map(bundles.map(bundle => [bundle.name, bundle]))
  const actions: HubAction[] = []
  for (const entry of entries) {
    const bundle = byName.get(entry.packageName)
    if (bundle === undefined || bundle.installed !== true) {
      const spec = installSpecFor(entry, dshVersion)
      if (spec !== undefined && typeof manager.installBundle === 'function') {
        let installSpec = spec
        let installable = true
        if (typeof manager.inspect === 'function') {
          try {
            const inspected = await manager.inspect(spec, {})
            if (inspected.ok) {
              if (inspected.value?.status === 'refused') installable = false
              else if (typeof inspected.value?.version === 'string' && inspected.value.version.trim().length > 0) {
                // Install the exact resolved version: pnpm can resolve a custom
                // dist-tag such as `dsh-0.3` to an older release than the tag
                // currently names, while `name@exact-version` is unambiguous.
                installSpec = `${entry.packageName}@${inspected.value.version.trim()}`
              }
            }
          } catch {
            // Older or reduced Plugin Manager surfaces may omit inspect; the
            // configured line spec remains a best-effort fallback.
          }
        }
        if (installable) actions.push({ kind: 'install', entry, spec: installSpec })
      }
      continue
    }
    if (bundle.availability !== undefined && bundle.availability !== 'profile') continue
    if (bundle.update !== 'registry') continue
    if (typeof manager.listVersions !== 'function' || typeof manager.updateBundle !== 'function') continue
    const lineSpec = installSpecFor(entry, dshVersion)
    if (lineSpec === undefined || !entry.installSpec.includes('{line}')) continue
    const tag = lineSpec.slice(lineSpec.lastIndexOf('@') + 1)
    try {
      const [listing, taggedVersion] = await Promise.all([
        manager.listVersions(entry.packageName, {}),
        resolveLineVersion(entry.packageName, tag),
      ])
      if (!listing.ok) continue
      if (taggedVersion === undefined || listedVersionIsMissing(listing.value, taggedVersion)) continue
      const target = listing.value?.versions?.find(version => version.version === taggedVersion)
      if (target === undefined || !usableRelease(target)) continue
      const candidate = {
        version: taggedVersion,
        ...listing.value?.registry === undefined ? {} : { registry: listing.value.registry },
      }
      actions.push({
        kind: 'update',
        entry,
        candidate,
        ...bundle.version === undefined ? {} : { installedVersion: bundle.version },
      })
    } catch {
      // One inaccessible package must not hide actions for the rest of the whitelist.
    }
  }
  const configured = new Set(entries.map(entry => entry.packageName))
  for (const bundle of [...byName.values()].sort((left, right) => left.name.localeCompare(right.name))) {
    if (configured.has(bundle.name) || bundle.name === PLUGIN_ID) continue
    if (bundle.installed !== true) continue
    if (bundle.availability !== undefined && bundle.availability !== 'profile') continue
    if (bundle.update !== 'registry') continue
    if (typeof manager.listVersions !== 'function' || typeof manager.updateBundle !== 'function') continue
    try {
      const listing = await manager.listVersions(bundle.name, {})
      if (!listing.ok) continue
      const candidate = pickUpdateCandidate(listing.value)
      if (candidate === undefined) continue
      actions.push({
        kind: 'update',
        entry: { packageName: bundle.name, installSpec: '' },
        candidate,
        ...bundle.version === undefined ? {} : { installedVersion: bundle.version },
      })
    } catch {
      // One inaccessible package must not hide actions for the other plugins.
    }
  }
  return { actions }
}

function listedVersionIsMissing(listing: VersionListing | undefined, version: string): boolean {
  return !Array.isArray(listing?.versions) || listing.versions.every(item => item.version !== version)
}

function successfulApplication(application: string | undefined): boolean {
  return application === 'applied' || application === 'restart-required'
}

function failedOutcome(error: string): HubActionResult {
  return { ok: false, restartRequired: false, error }
}

/** Execute one install or update through DSH's own Plugin Manager Remote. */
export async function executeHubAction(manager: PluginManagerLike, action: HubAction): Promise<HubActionResult> {
  try {
    if (action.kind === 'install') {
      if (typeof manager.installBundle !== 'function') return failedOutcome('Installing is unavailable in this DSH version')
      // The Remote protocol counts declared parameters even when the options
      // bag is optional in the generated types, so pass an explicit empty bag.
      const answer = await manager.installBundle(action.spec, {})
      if (!answer.ok) return failedOutcome(failureText(answer.error, 'Plugin Manager request failed'))
      const change = answer.value
      if (change === undefined || !successfulApplication(change.application)) {
        return failedOutcome(failureText(change?.error, `Install did not complete (${change?.application ?? 'unknown'})`))
      }
      return { ok: true, restartRequired: change.application === 'restart-required' }
    }
    if (typeof manager.updateBundle !== 'function') return failedOutcome('Updating is unavailable in this DSH version')
    const options = action.candidate.registry === undefined ? {} : { registry: action.candidate.registry }
    const answer = await manager.updateBundle(action.entry.packageName, action.candidate.version, options)
    if (!answer.ok) return failedOutcome(failureText(answer.error, 'Plugin Manager request failed'))
    const value = answer.value
    if (value?.step !== 'install') {
      return failedOutcome(failureText(value?.result?.error, `Update stopped at ${value?.step ?? 'an unknown step'}`))
    }
    const application = value.result?.application
    if (!successfulApplication(application)) {
      return failedOutcome(failureText(value.result?.error, `Update did not complete (${application ?? 'unknown'})`))
    }
    return { ok: true, restartRequired: application === 'restart-required' }
  } catch (error) {
    return failedOutcome(failureText(error, 'Plugin Manager request failed'))
  }
}

/** Stable key for a row while an action is in flight. */
export function actionKey(action: HubAction): string {
  return action.kind === 'install'
    ? `install:${action.entry.packageName}:${action.spec}`
    : `update:${action.entry.packageName}:${action.candidate.version}`
}

/** Stable identity of the currently actionable set, used for dismissal. */
export function actionSignature(actions: readonly HubAction[]): string {
  return actions.map(actionKey).sort().join('|')
}

/** Whether the user dismissed exactly this actionable set on this DSH version. */
export function isHubDismissed(
  actions: readonly HubAction[],
  dshVersion: string | undefined,
  storage: HubStorage | undefined = defaultStorage(),
): boolean {
  if (storage === undefined || actions.length === 0) return false
  try {
    const raw = storage.getItem(HUB_DISMISSAL_KEY)
    if (raw === null) return false
    const record = JSON.parse(raw) as { readonly dshVersion?: unknown; readonly signature?: unknown }
    return record.dshVersion === (dshVersion ?? '') && record.signature === actionSignature(actions)
  } catch {
    return false
  }
}

/** Persist dismissal until the actionable set or running DSH version changes. */
export function dismissHub(
  actions: readonly HubAction[],
  dshVersion: string | undefined,
  storage: HubStorage | undefined = defaultStorage(),
): void {
  if (storage === undefined || actions.length === 0) return
  try {
    storage.setItem(HUB_DISMISSAL_KEY, JSON.stringify({
      dshVersion: dshVersion ?? '',
      signature: actionSignature(actions),
    }))
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}
