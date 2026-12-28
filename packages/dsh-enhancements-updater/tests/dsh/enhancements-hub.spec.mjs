/** Real DSH client scenario for the updater's deterministic install/update flows. */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import {
  GENERIC_INSTALLED_VERSION,
  GENERIC_PACKAGE,
  GENERIC_UPDATE_VERSION,
  SIDECHAT_FIXTURE_VERSION,
  SIDECHAT_PACKAGE,
  startFixtureRegistry,
} from './fixture-registry.mjs'

const execFileAsync = promisify(execFile)

function packumentFor(registry, url) {
  const path = decodeURIComponent(new URL(url).pathname).replace(/^\/+|\/+$/gu, '')
  return registry.packuments.get(path)
}

export default {
  id: 'enhancements-hub',
  feature: 'enhancements-hub',
  // Runtime-probed targets include the older supported line, which is not in
  // the updater's declared range but is intentionally exercised by this suite.
  scope: 'supported',
  timeoutMs: 180000,
  async run({ page, screenshot, note, dshHome, target }) {
    const registry = await startFixtureRegistry({
      dshHome,
      dshVersion: target.dshVersion,
      publishSidechatLineTag: true,
    })
    try {
      // The browser-side line-tag lookup must read the same fixture registry as
      // the DSH Host so the scenario never depends on publication state.
      await page.route('https://registry.npmjs.org/**', async route => {
        const document = packumentFor(registry, route.request().url())
        if (document === undefined) {
          await route.fulfill({
            status: 404,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ error: 'not found' }),
          })
          return
        }
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(document),
        })
      })
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
      const hub = page.getByRole('region', { name: 'DSH Enhancements Updater' }).first()
      await hub.waitFor({ state: 'visible', timeout: 15000 })
      const body = await hub.innerText()
      assert.match(body, /Side chat enhancements/iu)
      assert.match(body, /Not installed|Install/iu)
      assert.doesNotMatch(body, /@other\/plugin/iu)
      assert.ok(registry.requests.includes(`/${SIDECHAT_PACKAGE}`), 'Hub did not inspect the fixture registry')
      await screenshot('01-enhancements-hub', 'DSH Enhancements Updater overlay')
      note(`Fixture registry offered ${SIDECHAT_PACKAGE}@${SIDECHAT_FIXTURE_VERSION} through dsh-${registry.line}: ${body.replaceAll('\n', ' | ')}`)

      const install = hub.getByRole('button', { name: 'Install', exact: true })
      const profileDir = join(dshHome, 'profiles', 'web')
      const profileManifest = join(profileDir, 'package.json')
      const workspaceFile = join(profileDir, 'pnpm-workspace.yaml')
      const savedWorkspace = readFileSync(workspaceFile, 'utf8')
      writeFileSync(workspaceFile, 'this: [is not valid yaml\n')
      try {
        await install.click()
        await hub.getByText(/^Action failed:/u).waitFor({ state: 'visible', timeout: 60000 })
        const failedInstall = await hub.innerText()
        note('After failed install: ' + failedInstall.replaceAll('\n', ' | '))
        assert.match(failedInstall, /Action failed:/iu)
        assert.match(failedInstall, /Install/u)
        await screenshot('02-enhancements-hub-install-failed', 'Hub after the real DSH install failure')
      } finally {
        // Restore the temporarily invalid pnpm workspace so the retry can succeed.
        writeFileSync(workspaceFile, savedWorkspace)
      }

      await install.click()
      await hub.getByText(/^Done\./u).waitFor({ state: 'visible', timeout: 90000 })
      // The success note appears before the follow-up listBundles/listVersions
      // inspection finishes; wait for the old install action to be replaced.
      await hub.getByRole('button', { name: 'Install', exact: true }).waitFor({ state: 'hidden', timeout: 60000 })
      const afterInstall = await hub.innerText()
      note('After install: ' + afterInstall.replaceAll('\n', ' | '))
      assert.doesNotMatch(afterInstall, /not installed/iu)
      // The fixture registry also publishes a newer stable bundle without
      // engines.dsh. DSH's generic listing accepts it, but the line tag still
      // names the installed release, so the updater must not offer the
      // historical build as an update.
      assert.doesNotMatch(afterInstall, /update to/iu)
      const installed = JSON.parse(readFileSync(profileManifest, 'utf8'))
      assert.equal(installed.dependencies?.[SIDECHAT_PACKAGE], SIDECHAT_FIXTURE_VERSION)
      assert.ok(registry.requests.some(path => path.startsWith('/tarballs/') && path.includes(SIDECHAT_PACKAGE)))
      await screenshot('03-enhancements-hub-installed', 'Hub after the real DSH install retry succeeded')

      await page.getByRole('button', { name: /^Plugins$/iu }).click()
      await page.getByText(SIDECHAT_PACKAGE, { exact: true }).first().waitFor({ state: 'visible', timeout: 15000 })
      await screenshot('04-sidechat-installed', 'DSH native Plugins page after the hub install')
      note(`Native Plugins page lists the installed ${SIDECHAT_PACKAGE} fixture bundle`)

      // A third-party installed plugin outside the whitelist uses DSH's generic
      // compatible-release detection. The fixture registry serves both the old
      // installed version and the newer compatible candidate without the public
      // npm registry or a real third-party package.
      await execFileAsync('pnpm', ['add', '--ignore-scripts', `${GENERIC_PACKAGE}@${GENERIC_INSTALLED_VERSION}`], {
        cwd: profileDir,
        env: process.env,
        timeout: 60000,
      })
      await page.reload({ waitUntil: 'domcontentloaded' })
      const refreshed = page.getByRole('region', { name: 'DSH Enhancements Updater' }).first()
      await refreshed.waitFor({ state: 'visible', timeout: 30000 })
      const genericBody = await refreshed.innerText()
      note('Non-whitelist update offer: ' + genericBody.replaceAll('\n', ' | '))
      assert.match(genericBody, new RegExp(GENERIC_PACKAGE, 'u'))
      assert.match(genericBody, new RegExp(`Update to ${GENERIC_UPDATE_VERSION.replaceAll('.', '\\.')}`, 'u'))
      await screenshot('05-non-whitelist-update-offer', 'Hub offering a DSH generic update for a non-whitelisted fixture')

      const genericUpdate = refreshed.getByRole('button', { name: /^Update to /u }).first()
      await genericUpdate.click()
      await refreshed.getByText(/^Done\./u).waitFor({ state: 'visible', timeout: 90000 })
      note('Non-whitelist update: ' + (await refreshed.innerText()).replaceAll('\n', ' | '))
      const updated = JSON.parse(readFileSync(profileManifest, 'utf8'))
      assert.equal(updated.dependencies?.[GENERIC_PACKAGE], GENERIC_UPDATE_VERSION)
      await screenshot('06-non-whitelist-update-done', 'Hub after the non-whitelisted generic update click')
    } finally {
      await registry.close()
    }
  },
}
