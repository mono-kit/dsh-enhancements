/** Run package-owned compatibility scenarios against real DSH Web clients. */
import { spawn } from 'node:child_process'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import {
  DSH_PACKAGE, discoverRuntimePackages, fetchPublishedVersions, resolvePackagePlan,
  scenarioAppliesToTarget,
} from './matrix.mjs'
import { startMockLlm } from './mock-llm.mjs'
import { captureReportImage, writeReports } from './report.mjs'

const isWindows = process.platform === 'win32'
const npxCommand = isWindows ? 'npx.cmd' : 'npx'
const pnpmCommand = isWindows ? 'pnpm.cmd' : 'pnpm'

function log(message) { process.stdout.write(`[dsh-compat] ${message}\n`) }
function logError(message) { process.stderr.write(`[dsh-compat] ${message}\n`) }

function runCommand(command, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    child.stdout.on('data', chunk => { stdout += String(chunk) })
    child.stderr.on('data', chunk => { stderr += String(chunk) })
    const timer = options.timeoutMs === undefined ? undefined : setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, options.timeoutMs)
    child.on('error', error => {
      if (timer !== undefined) clearTimeout(timer)
      rejectPromise(error)
    })
    child.on('close', code => {
      if (timer !== undefined) clearTimeout(timer)
      resolvePromise({ code: code ?? 1, stdout, stderr, timedOut })
    })
  })
}

function launchOptions() {
  return {
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    ...(process.env.DSH_MATRIX_CHROME_PATH
      ? { executablePath: process.env.DSH_MATRIX_CHROME_PATH }
      : { channel: process.env.DSH_MATRIX_BROWSER_CHANNEL || 'chrome' }),
  }
}

function safeSegment(value) {
  return String(value).replace(/[^a-zA-Z0-9._-]+/g, '-')
}

function toPosix(path) { return path.split(sep).join('/') }

async function loadScenarios(packageDir, scenarioIds) {
  const dir = join(packageDir, 'tests', 'dsh')
  if (!existsSync(dir)) return []
  const files = []
  const walk = directory => {
    for (const entry of readdirSync(directory, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name))) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.spec.mjs') || entry.name.endsWith('.spec.js')) files.push(path)
    }
  }
  walk(dir)
  const scenarios = []
  for (const file of files) {
    const module = await import(pathToFileURL(file).href)
    const scenario = module.default
    if (scenario === undefined || typeof scenario.id !== 'string' || typeof scenario.run !== 'function') {
      throw new Error(`${file} must export a scenario with id and run()`)
    }
    if (scenarioIds?.length && !scenarioIds.includes(scenario.id)) continue
    scenarios.push(scenario)
  }
  return scenarios
}

function workspacePackageMap(root) {
  const packages = new Map()
  for (const group of ['packages', 'libs', 'tools']) {
    const groupDir = join(root, group)
    if (!existsSync(groupDir)) continue
    for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const dir = join(groupDir, entry.name)
      const manifestPath = join(dir, 'package.json')
      if (!existsSync(manifestPath)) continue
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      packages.set(manifest.name, { name: manifest.name, version: manifest.version, dir, manifest })
    }
  }
  return packages
}

function workspaceDependencyClosure(packageMap, rootName) {
  const closure = new Map()
  const visit = name => {
    if (closure.has(name)) return
    const packageInfo = packageMap.get(name)
    if (packageInfo === undefined) return
    closure.set(name, packageInfo)
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const dependency of Object.keys(packageInfo.manifest[field] ?? {})) {
        if (packageMap.has(dependency)) visit(dependency)
      }
    }
  }
  visit(rootName)
  return [...closure.values()].sort((left, right) => left.name.localeCompare(right.name))
}

async function packOnePackage({ root, packageName, packDir, env }) {
  mkdirSync(packDir, { recursive: true })
  const before = new Set(readdirSync(packDir))
  const result = await runCommand(pnpmCommand, [
    '--filter', packageName, 'pack', '--pack-destination', packDir,
  ], { cwd: root, env, timeoutMs: 120000 })
  if (result.code !== 0) {
    throw new Error(`pack failed for ${packageName}:\n${(result.stderr || result.stdout).slice(-2000)}`)
  }
  const tarball = readdirSync(packDir).find(name => name.endsWith('.tgz') && !before.has(name))
  if (tarball === undefined) throw new Error(`pack produced no tarball for ${packageName}`)
  return join(packDir, tarball)
}

async function rewriteTarballWorkspaceDependencies(tarball, tarballs) {
  const temp = mkdtempSync(join(tmpdir(), 'dsh-compat-tarball-'))
  try {
    const extracted = await runCommand('tar', ['-xzf', tarball, '-C', temp], { timeoutMs: 60000 })
    if (extracted.code !== 0) {
      throw new Error(`could not extract ${tarball}:\n${(extracted.stderr || extracted.stdout).slice(-1000)}`)
    }
    const manifestPath = join(temp, 'package', 'package.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const dependency of Object.keys(manifest[field] ?? {})) {
        const dependencyTarball = tarballs.get(dependency)
        if (dependencyTarball !== undefined) manifest[field][dependency] = `file:${dependencyTarball}`
      }
    }
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
    const packed = await runCommand('tar', ['-czf', tarball, '-C', temp, 'package'], {
      timeoutMs: 60000,
      env: { COPYFILE_DISABLE: '1' },
    })
    if (packed.code !== 0) {
      throw new Error(`could not rewrite ${tarball}:\n${(packed.stderr || packed.stdout).slice(-1000)}`)
    }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

async function packWorkspaceClosure({ root, packageInfo, packDir, env }) {
  const packageMap = workspacePackageMap(root)
  const closure = workspaceDependencyClosure(packageMap, packageInfo.name)
  const tarballs = new Map()
  for (const dependency of closure) {
    tarballs.set(dependency.name, await packOnePackage({
      root, packageName: dependency.name, packDir, env,
    }))
  }
  for (const tarball of tarballs.values()) {
    await rewriteTarballWorkspaceDependencies(tarball, tarballs)
  }
  const targetTarball = tarballs.get(packageInfo.name)
  if (targetTarball === undefined) throw new Error(`no tarball packed for ${packageInfo.name}`)
  return targetTarball
}

async function runDshCommand({ dshVersion, args, dshHome, npmCache, cwd, extraEnv = {}, timeoutMs = 180000 }) {
  return await runCommand(npxCommand, [
    '--yes', `${DSH_PACKAGE}@${dshVersion}`, ...args,
  ], {
    cwd,
    timeoutMs,
    env: {
      DSH_HOME: dshHome,
      npm_config_cache: npmCache,
      ...extraEnv,
    },
  })
}

export function renderProfilePatch({ dshHome, mockUrl }) {
  const documentsDirectory = join(dshHome, 'Documents')
  return `# Generated by @monozx/dsh-compat-matrix. Temporary test profile only.
- id: llm-pi-ai
  config:
    providers:
      mock:
        apiKeyEnv: MOCK_API_KEY
        api: openai-completions
        baseURL: ${mockUrl}
        models:
          - id: dsh-compat-chat
            name: Mock Chat
            contextWindow: 65536
            maxTokens: 4096
- id: agent-default-model
  name: "@deepseek-ai/dsh-agent-default-model"
  config:
    provider: mock
    model: dsh-compat-chat
- id: ui-settings-general
  name: "@deepseek-ai/dsh-client-ui-settings-general"
  config:
    welcomeNoticeVersion: "2026-09-28.1"
- id: workspace-controller
  config:
    documentsDirectory: ${JSON.stringify(documentsDirectory)}
`
}

function writeProfilePatch(options) {
  const patchPath = join(options.dshHome, 'profiles', 'web', 'cordis.patch.yml')
  if (!existsSync(patchPath)) throw new Error(`DSH profile patch was not created: ${patchPath}`)
  const patch = renderProfilePatch(options)
  writeFileSync(patchPath, patch)
}

async function startDshWeb({ dshVersion, dshHome, npmCache, cwd }) {
  const child = spawn(npxCommand, [
    '--yes', `${DSH_PACKAGE}@${dshVersion}`,
    'web', '--port', '0', '--host', '127.0.0.1', '--no-open',
  ], {
    cwd,
    env: {
      ...process.env,
      DSH_HOME: dshHome,
      npm_config_cache: npmCache,
      MOCK_API_KEY: 'dsh-compat-local-key',
    },
    detached: !isWindows,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', chunk => { stdout += String(chunk) })
  child.stderr.on('data', chunk => { stderr += String(chunk) })
  return await new Promise((resolvePromise, rejectPromise) => {
    let settled = false
    const finish = (error, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) rejectPromise(error); else resolvePromise(value)
    }
    const check = () => {
      const match = stdout.match(/dsh web:\s*(https?:\/\/\S+)/)
      if (match !== null) finish(null, { child, url: match[1], getLogs: () => ({ stdout, stderr }) })
    }
    const timer = setTimeout(() => {
      finish(new Error(`DSH web did not start within 120s for ${dshVersion}\n${(stderr || stdout).slice(-2000)}`))
    }, 120000)
    child.stdout.on('data', check)
    child.stderr.on('data', check)
    child.once('error', error => finish(error))
    child.once('exit', code => finish(new Error(`DSH web exited early (${code ?? 'signal'}) for ${dshVersion}\n${(stderr || stdout).slice(-2000)}`)))
    check()
  })
}

async function stopDshWeb(server) {
  const { child } = server
  if (child.exitCode !== null) return
  try {
    if (isWindows) child.kill('SIGTERM')
    else process.kill(-child.pid, 'SIGTERM')
  } catch {
    try { child.kill('SIGTERM') } catch {}
  }
  await new Promise(resolvePromise => {
    const timer = setTimeout(() => {
      try {
        if (isWindows) child.kill('SIGKILL')
        else process.kill(-child.pid, 'SIGKILL')
      } catch {}
      resolvePromise()
    }, 2000)
    child.once('exit', () => { clearTimeout(timer); resolvePromise() })
  })
}

async function dismissStartupNotice(page) {
  const continueButton = page.getByRole('button', { name: /^(Continue|继续)$/ })
  // First-run notices appear after different delays across DSH releases.
  // Wait until the composer is actually interactive (not inside an inert
  // background while the notice is open), clicking Continue whenever it shows.
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (await continueButton.first().isVisible().catch(() => false)) {
      await continueButton.first().click().catch(() => {})
      await page.waitForTimeout(250)
      continue
    }
    const ready = await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('[data-composer-input="true"]')]
      const input = inputs.find(candidate => {
        const label = candidate.getAttribute('aria-label') ?? ''
        return /Message or run a task|Describe what you want to build/.test(label)
          && candidate.closest('[data-sidebar-right-session]') === null
      })
      return input !== undefined && input.closest('[inert]') === null
        && input.getBoundingClientRect().width > 0
    }).catch(() => false)
    if (ready) return
    await page.waitForTimeout(250)
  }
  await page.getByRole('textbox', {
    name: /Describe what you want to build|Message or run a task/,
  }).first().waitFor({ state: 'visible', timeout: 20000 })
}

async function runOneScenario({ scenario, server, browser, target, packageInfo, outDir, mock, slowMs, dshHome }) {
  const started = Date.now()
  const targetDir = join(outDir, 'targets', safeSegment(packageInfo.name), safeSegment(target.dshVersion), safeSegment(scenario.id))
  const screenshotsDir = join(targetDir, 'screenshots')
  mkdirSync(screenshotsDir, { recursive: true })
  const consoleErrors = []
  const pageErrors = []
  const notes = []
  const screenshots = []
  let context
  let page
  try {
    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      deviceScaleFactor: 1,
    })
    page = await context.newPage()
    page.setDefaultTimeout(20000)
    page.on('pageerror', error => { pageErrors.push(String(error?.message ?? error)) })
    page.on('console', message => {
      if (message.type() !== 'error') return
      const text = message.text()
      const ignored = (scenario.ignoreConsoleErrors ?? []).some(pattern =>
        pattern instanceof RegExp ? pattern.test(text) : new RegExp(pattern).test(text))
      if (!ignored) consoleErrors.push(text)
    })
    await page.goto(server.url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await dismissStartupNotice(page)
    const screenshot = async (id, label, targetPage = page) => {
      const file = join(screenshotsDir, `${safeSegment(id)}.png`)
      await targetPage.screenshot({ path: file, fullPage: false })
      const rel = toPosix(relative(outDir, file))
      screenshots.push({ id, label: label ?? id, path: rel })
      return rel
    }
    const timeoutMs = scenario.timeoutMs ?? 120000
    let timer
    try {
      await Promise.race([
        scenario.run({
          page,
          url: server.url,
          browser,
          target,
          packageInfo,
          mock,
          slowMs,
          outDir,
          dshHome,
          screenshotsDir,
          screenshot,
          note: text => { notes.push(String(text)) },
        }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`scenario timed out after ${timeoutMs}ms`)), timeoutMs)
        }),
      ])
    } finally {
      if (timer !== undefined) clearTimeout(timer)
    }
    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      throw new Error([
        pageErrors.length > 0 ? `page errors: ${pageErrors.join(' | ')}` : '',
        consoleErrors.length > 0 ? `console errors: ${consoleErrors.join(' | ')}` : '',
      ].filter(Boolean).join('; '))
    }
    return {
      packageName: packageInfo.name,
      packageVersion: packageInfo.version,
      dshVersion: target.dshVersion,
      negative: target.negative === true,
      requiredPlugins: target.requiredPlugins,
      scenarioId: scenario.id,
      feature: scenario.feature,
      status: 'passed',
      durationMs: Date.now() - started,
      notes,
      screenshots,
    }
  } catch (error) {
    if (page !== undefined) {
      try { await screenshotIfPossible(page, screenshots, screenshotsDir, outDir) } catch {}
    }
    return {
      packageName: packageInfo.name,
      packageVersion: packageInfo.version,
      dshVersion: target.dshVersion,
      negative: target.negative === true,
      requiredPlugins: target.requiredPlugins,
      scenarioId: scenario.id,
      feature: scenario.feature,
      status: 'failed',
      durationMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
      notes,
      screenshots,
      consoleErrors,
      pageErrors,
    }
  } finally {
    try { await context?.close() } catch {}
    // Keep unused variables referenced for debugging snapshots in the report.
    void mock
  }
}

async function screenshotIfPossible(page, screenshots, dir, outDir) {
  const file = join(dir, 'failure.png')
  await page.screenshot({ path: file, fullPage: false })
  screenshots.push({ id: 'failure', label: 'Failure state', path: toPosix(relative(outDir, file)) })
}

async function runTarget({ root, packageInfo, target, tarball, outDir, scenarioList, slowMs, npmCache, workRoot, keepTemp }) {
  const label = `${packageInfo.name} @ DSH ${target.dshVersion}`
  log(`${label}: preparing isolated client`)
  const targetWork = mkdtempSync(join(workRoot, 'target-'))
  const dshHome = join(targetWork, 'dsh-home')
  const browserData = join(targetWork, 'browser')
  const mock = await startMockLlm({ slowMs })
  let server
  let browser
  try {
    // Let the target CLI create its own fresh web profile before adding bundles.
    const bootstrap = await runDshCommand({
      dshVersion: target.dshVersion,
      args: ['web', '--help'],
      dshHome,
      npmCache,
      cwd: root,
    })
    if (bootstrap.code !== 0 || !existsSync(join(dshHome, 'profiles', 'web', 'package.json'))) {
      throw new Error(`could not create DSH profile for ${target.dshVersion}:\n${(bootstrap.stderr || bootstrap.stdout).slice(-2000)}`)
    }
    for (const plugin of target.requiredPlugins) {
      const installed = await runDshCommand({
        dshVersion: target.dshVersion,
        args: ['plugin', '--profile', 'web', 'add', `${plugin.name}@${plugin.version}`],
        dshHome,
        npmCache,
        cwd: root,
      })
      if (installed.code !== 0) {
        throw new Error(`could not install ${plugin.name}@${plugin.version} for DSH ${target.dshVersion}:\n${(installed.stderr || installed.stdout).slice(-2000)}`)
      }
    }
    if (target.negative === true) {
      // Negative scenarios exercise the advisory-warning path for a package
      // that still loads outside its declared range. The real CLI refuses that
      // install through engines.dsh, so grant the exact-version exemption in
      // this temporary profile before installing the package under test.
      const exempted = await runDshCommand({
        dshVersion: target.dshVersion,
        args: [
          'plugin', '--profile', 'web', 'allow-version',
          `${packageInfo.name}@${packageInfo.version}`,
          '--dsh-version', target.dshVersion, '--accept-risk',
        ],
        dshHome,
        npmCache,
        cwd: root,
      })
      if (exempted.code !== 0) {
        throw new Error(`could not exempt ${packageInfo.name}@${packageInfo.version} on DSH ${target.dshVersion}:\n${(exempted.stderr || exempted.stdout).slice(-2000)}`)
      }
    }
    const packed = await runDshCommand({
      dshVersion: target.dshVersion,
      args: ['plugin', '--profile', 'web', 'add', tarball],
      dshHome,
      npmCache,
      cwd: root,
    })
    if (packed.code !== 0) {
      throw new Error(`could not install ${packageInfo.name} for DSH ${target.dshVersion}:\n${(packed.stderr || packed.stdout).slice(-2000)}`)
    }
    writeProfilePatch({ dshHome, mockUrl: mock.url })
    server = await startDshWeb({ dshVersion: target.dshVersion, dshHome, npmCache, cwd: root })
    browser = await chromium.launch(launchOptions())
    log(`${label}: running ${scenarioList.map(scenario => scenario.id).join(', ')}`)
    const results = []
    for (const scenario of scenarioList) {
      const result = await runOneScenario({
        scenario, server, browser, target, packageInfo, outDir, mock, slowMs, dshHome,
      })
      results.push(result)
      log(`${label} / ${scenario.id}: ${result.status} (${(result.durationMs / 1000).toFixed(1)}s)`)
      if (result.status === 'failed') logError(`${label} / ${scenario.id}: ${result.error}`)
    }
    writeFileSync(join(outDir, 'targets', safeSegment(packageInfo.name), safeSegment(target.dshVersion), 'mock-requests.json'), `${JSON.stringify(mock.requests, null, 2)}\n`)
    return results
  } catch (error) {
    const targetDir = join(outDir, 'targets', safeSegment(packageInfo.name), safeSegment(target.dshVersion))
    mkdirSync(targetDir, { recursive: true })
    writeFileSync(join(targetDir, 'target-error.log'), `${error instanceof Error ? error.stack ?? error.message : String(error)}\n`)
    logError(`${label}: setup failed: ${error instanceof Error ? error.message : String(error)}`)
    return scenarioList.map(scenario => ({
      packageName: packageInfo.name,
      packageVersion: packageInfo.version,
      dshVersion: target.dshVersion,
      negative: target.negative === true,
      requiredPlugins: target.requiredPlugins,
      scenarioId: scenario.id,
      feature: scenario.feature,
      status: 'failed',
      durationMs: 0,
      error: error instanceof Error ? error.message : String(error),
      notes: [],
      screenshots: [],
    }))
  } finally {
    try { await browser?.close() } catch {}
    if (server !== undefined) await stopDshWeb(server)
    await mock.close()
    if (keepTemp) log(`${label}: kept temp profile at ${dshHome}`)
    else {
      try { rmSync(targetWork, { recursive: true, force: true }) } catch {}
    }
    void browserData
  }
}

/**
 * Execute the requested packages, DSH targets and scenarios.
 * @returns report object with generatedAt and results.
 */
export async function runMatrix({
  root,
  outDir,
  profile = 'pr',
  packages = [],
  explicitDsh = [],
  scenarioIds = [],
  slowMs = 7000,
  keepTemp = false,
  skipBuild = false,
}) {
  const resolvedOut = resolve(root, outDir)
  rmSync(resolvedOut, { recursive: true, force: true })
  mkdirSync(resolvedOut, { recursive: true })
  const allPackages = discoverRuntimePackages(root)
  let selected = allPackages.filter(packageInfo => packages.length === 0 || packages.includes(packageInfo.name) || packages.includes(packageInfo.dir.split(sep).at(-1)))
  if (packages.length > 0 && selected.length !== packages.length) {
    const found = new Set(selected.map(pkg => pkg.name))
    const missing = packages.filter(name => !found.has(name) && !selected.some(pkg => pkg.dir.endsWith(sep + name)))
    if (missing.length > 0) throw new Error(`unknown or non-runtime package(s): ${missing.join(', ')}`)
  }
  if (selected.length === 0) throw new Error('no packages with support.json were selected')
  if (profile === 'negative' && explicitDsh.length === 0) {
    selected = selected.filter(packageInfo => packageInfo.negativeTargets.length > 0)
    if (selected.length === 0) {
      throw new Error('negative profile found no tests/dsh/targets.json with negative DSH versions')
    }
  }
  const versions = await fetchPublishedVersions(DSH_PACKAGE)
  const results = []
  const workRoot = mkdtempSync(join(tmpdir(), 'dsh-compat-matrix-'))
  const npmCache = process.env.DSH_MATRIX_NPM_CACHE || join(root, '.cache', 'dsh-compat', 'npm-cache')
  mkdirSync(npmCache, { recursive: true })
  try {
    for (const packageInfo of selected) {
      const scenarioList = await loadScenarios(packageInfo.dir, scenarioIds)
      if (scenarioList.length === 0) {
        throw new Error(`no compatibility scenarios found for ${packageInfo.name}${scenarioIds.length ? ` matching ${scenarioIds.join(', ')}` : ''}`)
      }
      const env = { npm_config_cache: npmCache }
      if (!skipBuild) {
        const packageMap = workspacePackageMap(root)
        const closure = workspaceDependencyClosure(packageMap, packageInfo.name)
          .filter(dependency => typeof dependency.manifest.scripts?.build === 'string')
        log(`${packageInfo.name}: building current workspace dependency closure (${closure.map(dependency => dependency.name).join(', ')})`)
        let buildError
        for (const dependency of closure) {
          const built = await runCommand(pnpmCommand, ['--filter', dependency.name, 'run', 'build'], {
            cwd: root, env, timeoutMs: 180000,
          })
          if (built.code !== 0) {
            buildError = `build failed for ${dependency.name}:\n${(built.stderr || built.stdout).slice(-2000)}`
            break
          }
        }
        if (buildError !== undefined) {
          const error = buildError
          logError(error)
          for (const scenario of scenarioList) {
            results.push({
              packageName: packageInfo.name,
              packageVersion: packageInfo.version,
              dshVersion: 'unresolved',
              scenarioId: scenario.id,
              feature: scenario.feature,
              status: 'failed',
              durationMs: 0,
              error,
              notes: [],
              screenshots: [],
            })
          }
          continue
        }
      }
      let plan
      let tarball
      try {
        plan = await resolvePackagePlan({
          packageInfo,
          versions,
          profile,
          explicit: explicitDsh,
        })
        tarball = await packWorkspaceClosure({ root, packageInfo, packDir: join(workRoot, safeSegment(packageInfo.name)), env })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        logError(`${packageInfo.name}: could not resolve or pack: ${message}`)
        for (const scenario of scenarioList) {
          results.push({
            packageName: packageInfo.name,
            packageVersion: packageInfo.version,
            dshVersion: 'unresolved',
            scenarioId: scenario.id,
            feature: scenario.feature,
            status: 'failed',
            durationMs: 0,
            error: message,
            notes: [],
            screenshots: [],
          })
        }
        continue
      }
      let executed = 0
      for (const target of plan.targets) {
        const targetScenarios = scenarioList.filter(scenario =>
          scenarioAppliesToTarget(scenario, { negative: target.negative === true }))
        if (targetScenarios.length === 0) {
          log(`${packageInfo.name} @ DSH ${target.dshVersion}: no ${target.negative ? 'unsupported' : 'supported'} scenarios, skipping target`)
          continue
        }
        executed += targetScenarios.length
        const targetResults = await runTarget({
          root,
          packageInfo,
          target,
          tarball,
          outDir: resolvedOut,
          scenarioList: targetScenarios,
          slowMs,
          npmCache,
          workRoot,
          keepTemp,
        })
        results.push(...targetResults)
      }
      if (executed === 0) {
        throw new Error(`${packageInfo.name}: no scenarios apply to the resolved targets (check scenario scope and profile)`)
      }
    }
  } finally {
    if (!keepTemp) {
      try { rmSync(workRoot, { recursive: true, force: true }) } catch {}
    }
  }
  const report = writeReports({
    outDir: resolvedOut,
    results,
    metadata: {
      profile,
      packages: selected.map(packageInfo => ({
        name: packageInfo.name,
        version: packageInfo.version,
        negativeTargets: packageInfo.negativeTargets,
      })),
      dshTargets: [...new Set(results.map(result => result.dshVersion))],
    },
  })
  try {
    await captureReportImage(resolvedOut)
  } catch (error) {
    logError(`summary image could not be generated: ${error instanceof Error ? error.message : String(error)}`)
  }
  log(`report: ${join(resolvedOut, 'report.html')}`)
  return report
}
