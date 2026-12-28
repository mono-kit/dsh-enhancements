/** Resolve package-owned DSH support policies into concrete client test targets. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  compareVersions, isDshVersionSupported, isValidVersion,
} from './semver.mjs'

const DSH_PACKAGE = '@deepseek-ai/dsh'

function versionList(raw) {
  return Object.keys(raw?.versions ?? {}).filter(isValidVersion)
}

/**
 * Discover runnable DSH plugin packages: those with a support.json policy.
 * @param root repository root.
 * @returns package metadata sorted by name.
 */
export function discoverRuntimePackages(root) {
  const packagesDir = join(root, 'packages')
  return readdirSync(packagesDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => join(packagesDir, entry.name))
    .filter(dir => existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'support.json')))
    .map(dir => {
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      const support = JSON.parse(readFileSync(join(dir, 'support.json'), 'utf8'))
      return {
        name: manifest.name,
        version: manifest.version,
        dir,
        support,
        negativeTargets: readNegativeTargets(dir),
      }
    })
    .sort((left, right) => left.name.localeCompare(right.name))
}

/**
 * Read a package's optional unsupported-target test configuration. This is
 * deliberately separate from support.json: negative targets verify graceful
 * degradation and never widen the published support range.
 * @param packageDir package directory.
 * @returns negative DSH target versions, or an empty array when unconfigured.
 */
export function readNegativeTargets(packageDir) {
  const targetsPath = join(packageDir, 'tests', 'dsh', 'targets.json')
  if (!existsSync(targetsPath)) return []
  const raw = JSON.parse(readFileSync(targetsPath, 'utf8'))
  const negative = raw?.negative ?? []
  if (!Array.isArray(negative)) throw new Error(`${targetsPath}: "negative" must be an array`)
  for (const version of negative) {
    if (typeof version !== 'string' || !isValidVersion(version)) {
      throw new Error(`${targetsPath}: invalid negative DSH version: ${String(version)}`)
    }
  }
  return [...new Set(negative)].sort(compareVersions)
}

/**
 * Decide whether a scenario applies to a supported or unsupported target.
 * Unsupported scenarios are never counted as evidence for the supported range.
 * @param scenario scenario default export.
 * @param options.negative whether the target is an intentional negative target.
 * @returns true when the scenario should run for the target.
 */
export function scenarioAppliesToTarget(scenario, { negative = false } = {}) {
  const scope = scenario.scope ?? 'supported'
  if (!['supported', 'unsupported', 'all'].includes(scope)) {
    throw new Error(`scenario ${scenario.id}: scope must be supported, unsupported or all, got ${scope}`)
  }
  if (scope === 'all') return true
  return (scope === 'unsupported') === negative
}

/**
 * Select concrete DSH versions for one package.
 * @param options.support support.json contents.
 * @param options.versions all published DSH versions.
 * @param options.profile `pr` keeps baseline and newest supported; `full` keeps every supported version.
 * @param options.negativeTargets out-of-range versions from tests/dsh/targets.json.
 * @param options.explicit explicitly requested DSH versions, if any.
 * @returns sorted unique semver target strings.
 */
export function resolveTargets({ support, versions, profile = 'pr', negativeTargets = [], explicit = [] }) {
  if (explicit.length > 0) {
    for (const version of explicit) {
      if (!isValidVersion(version)) throw new Error(`invalid explicit DSH version: ${version}`)
    }
    return [...new Set(explicit)].sort(compareVersions)
  }
  if (profile === 'negative') {
    const targets = [...new Set(negativeTargets)]
    for (const version of targets) {
      if (typeof version !== 'string' || !isValidVersion(version)) {
        throw new Error(`invalid negative DSH version: ${String(version)}`)
      }
    }
    if (targets.length === 0) {
      throw new Error('negative profile requires tests/dsh/targets.json with a non-empty "negative" array')
    }
    return targets.sort(compareVersions)
  }
  const range = support?.dsh?.supportedRange
  const baseline = support?.dsh?.baseline
  if (typeof range !== 'string' || range.trim() === '') throw new Error('support.json requires dsh.supportedRange')
  if (typeof baseline !== 'string' || !isValidVersion(baseline)) throw new Error('support.json requires a valid dsh.baseline')
  const runtimeTargets = support?.dsh?.runtimeTargets ?? []
  if (!Array.isArray(runtimeTargets)) throw new Error('support.json requires dsh.runtimeTargets to be an array')
  for (const version of runtimeTargets) {
    if (typeof version !== 'string' || !isValidVersion(version)) {
      throw new Error(`support.json requires valid DSH versions in dsh.runtimeTargets, got ${String(version)}`)
    }
  }
  const supported = [...new Set(versions)].filter(version => isDshVersionSupported(version, range)).sort(compareVersions)
  if (profile === 'full') {
    if (supported.length === 0) throw new Error(`no published DSH version satisfies ${range}`)
    return [...new Set([...supported, ...runtimeTargets])].sort(compareVersions)
  }
  if (profile !== 'pr') throw new Error(`unknown matrix profile: ${profile}`)
  const latest = supported.at(-1)
  if (supported.length === 0) throw new Error(`no published DSH version satisfies ${range}`)
  const targets = [baseline, latest, ...runtimeTargets]
  return [...new Set(targets)].sort(compareVersions)
}

/**
 * Pick the official companion plugin version for one DSH target.
 * Prefer an exact same-version release, then the newest eligible release not
 * newer than the DSH target. This avoids pairing a 0.4 plugin with a 0.3 host.
 * @param options.availableVersions plugin versions from npm.
 * @param options.minimumVersion minimumVersion from support.json requiredPlugins.
 * @param options.dshVersion target DSH version.
 * @returns the selected plugin version.
 */
export function pickPluginVersion({ availableVersions, minimumVersion, dshVersion }) {
  if (!isValidVersion(minimumVersion)) throw new Error(`invalid minimum plugin version: ${minimumVersion}`)
  const candidates = [...new Set(availableVersions)]
    .filter(isValidVersion)
    .filter(version => compareVersions(version, minimumVersion) >= 0)
    .filter(version => compareVersions(version, dshVersion) <= 0)
    .sort(compareVersions)
  if (candidates.length === 0) {
    throw new Error(`no plugin version satisfies >=${minimumVersion} and <=${dshVersion}`)
  }
  if (candidates.includes(dshVersion)) return dshVersion
  return candidates.at(-1)
}

/** Fetch published versions for one npm package using the public registry. */
export async function fetchPublishedVersions(packageName, fetchImpl = fetch) {
  const encoded = packageName.startsWith('@')
    ? `@${encodeURIComponent(packageName.slice(1))}`
    : encodeURIComponent(packageName)
  const response = await fetchImpl(`https://registry.npmjs.org/${encoded}`)
  if (!response.ok) throw new Error(`npm registry returned ${response.status} for ${packageName}`)
  return versionList(await response.json())
}

/** Build the full target plan for a runtime package, including companion plugins. */
export async function resolvePackagePlan({ packageInfo, versions, profile, explicit = [], fetchImpl = fetch }) {
  const dshTargets = resolveTargets({
    support: packageInfo.support,
    versions,
    profile,
    negativeTargets: packageInfo.negativeTargets ?? [],
    explicit,
  })
  const negativeOf = dshVersion => profile === 'negative'
    || (explicit.length > 0
      && typeof packageInfo.support?.dsh?.supportedRange === 'string'
      && !isDshVersionSupported(dshVersion, packageInfo.support.dsh.supportedRange))
  const requiredPlugins = []
  for (const [name, requirement] of Object.entries(packageInfo.support.requiredPlugins ?? {})) {
    const pluginVersions = await fetchPublishedVersions(name, fetchImpl)
    for (const dshVersion of dshTargets) {
      // Negative targets exercise degradation on an intentionally unsupported
      // host. Their companion plugins may not publish a build for that DSH
      // line, so only the package under test is installed there.
      if (negativeOf(dshVersion)) continue
      requiredPlugins.push({
        name,
        minimumVersion: requirement.minimumVersion,
        version: pickPluginVersion({
          availableVersions: pluginVersions,
          minimumVersion: requirement.minimumVersion,
          dshVersion,
        }),
        dshVersion,
      })
    }
  }
  return {
    packageInfo,
    targets: dshTargets.map(dshVersion => ({
      dshVersion,
      negative: negativeOf(dshVersion),
      requiredPlugins: requiredPlugins
        .filter(plugin => plugin.dshVersion === dshVersion)
        .map(({ name, version, minimumVersion }) => ({ name, version, minimumVersion })),
    })),
  }
}

export { DSH_PACKAGE }
