/** Minimal semantic-version support for DSH target resolution. */

const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

function parseVersion(version) {
  const match = VERSION_PATTERN.exec(version.trim())
  if (match === null) return undefined
  const prerelease = match[4] === undefined
    ? []
    : match[4].split('.').map(part => /^\d+$/.test(part) ? Number(part) : part)
  if (prerelease.some(part => part === '')) return undefined
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease }
}

function comparePrerelease(left, right) {
  if (left.length === 0 && right.length === 0) return 0
  if (left.length === 0) return 1
  if (right.length === 0) return -1
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const a = left[index]
    const b = right[index]
    if (a === undefined) return -1
    if (b === undefined) return 1
    if (a === b) continue
    if (typeof a === 'number' && typeof b === 'number') return a > b ? 1 : -1
    if (typeof a === 'number') return -1
    if (typeof b === 'number') return 1
    return a > b ? 1 : -1
  }
  return 0
}

/** Compare two semantic versions, including prerelease precedence. */
export function compareVersions(left, right) {
  const a = parseVersion(left)
  const b = parseVersion(right)
  if (a === undefined || b === undefined) {
    throw new TypeError(`invalid semantic version: ${a === undefined ? left : right}`)
  }
  if (a.major !== b.major) return a.major > b.major ? 1 : -1
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1
  return comparePrerelease(a.prerelease, b.prerelease)
}

/** Whether a string is a semantic version understood by this package. */
export function isValidVersion(version) {
  return parseVersion(version) !== undefined
}

/** Test one DSH version against an exact or caret range. */
export function isDshVersionSupported(version, range) {
  const candidate = version.trim()
  const wanted = range.trim()
  if (!isValidVersion(candidate) || wanted.length === 0) return false
  if (!wanted.startsWith('^')) return candidate.replace(/^v/, '') === wanted.replace(/^v/, '')
  const base = wanted.slice(1).trim()
  const parsed = parseVersion(base)
  if (parsed === undefined || compareVersions(candidate, base) < 0) return false
  const upper = parsed.major > 0
    ? `${parsed.major + 1}.0.0-0`
    : parsed.minor > 0
      ? `0.${parsed.minor + 1}.0-0`
      : `0.0.${parsed.patch + 1}-0`
  return compareVersions(candidate, upper) < 0
}
