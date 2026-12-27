/** Real DSH client scenario for the minimal cross-version install/update hub. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export default {
  id: 'enhancements-hub',
  feature: 'enhancements-hub',
  // This survivor is runtime-probed: run it on explicit targets outside the
  // primary support line as well as on the baseline.
  scope: 'all',
  timeoutMs: 180000,
  async run({ page, screenshot, note, dshHome }) {
    await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
    const hub = page.getByRole('region', { name: 'DSH Enhancements Updater' }).first()
    await hub.waitFor({ state: 'visible', timeout: 15000 })
    const body = await hub.innerText()
    assert.match(body, /Side chat enhancements/iu)
    assert.match(body, /Not installed|Install/iu)
    assert.doesNotMatch(body, /@other\/plugin/iu)
    await screenshot('01-enhancements-hub', 'DSH Enhancements Updater overlay')
    note('Initial hub offer: ' + body.replaceAll('\n', ' | '))

    const install = hub.getByRole('button', { name: 'Install', exact: true })
    const profileDir = join(dshHome, 'profiles', 'web')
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
    // The 0.4.0 package predates generated engines.dsh, so DSH 0.3's
    // listVersions alone would call it compatible. The updater's line-tag
    // check must keep the installed newest 0.3 release from being offered 0.4.
    assert.doesNotMatch(afterInstall, /update to/iu)
    await screenshot('03-enhancements-hub-installed', 'Hub after the real DSH install retry succeeded')

    await page.getByRole('button', { name: /^Plugins$/iu }).click()
    await page.getByText('Side chat enhancements', { exact: true }).first().waitFor({ state: 'visible', timeout: 15000 })
    await screenshot('04-sidechat-installed', 'DSH native Plugins page after the hub install')
    note('Native Plugins page lists the installed Side chat enhancements bundle')

    // A third-party installed plugin outside the whitelist uses DSH's generic
    // compatible-release detection. Install an older release without enabling
    // it, reload so the hub sees it, then exercise the generic update path.
    execFileSync('pnpm', ['add', '--ignore-scripts', 'dsh-plugin-message-history@1.0.5'], {
      cwd: profileDir,
      env: process.env,
      stdio: 'pipe',
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    const refreshed = page.getByRole('region', { name: 'DSH Enhancements Updater' }).first()
    await refreshed.waitFor({ state: 'visible', timeout: 30000 })
    const genericBody = await refreshed.innerText()
    note('Non-whitelist update offer: ' + genericBody.replaceAll('\n', ' | '))
    assert.match(genericBody, /dsh-plugin-message-history/u)
    assert.match(genericBody, /Update to \d+\.\d+\.\d+/u)
    await screenshot('05-non-whitelist-update-offer', 'Hub offering a DSH generic update for a non-whitelisted plugin')

    const genericUpdate = refreshed.getByRole('button', { name: /^Update to /u }).first()
    await genericUpdate.click()
    await refreshed.getByText(/^Done\./u).waitFor({ state: 'visible', timeout: 90000 })
    note('Non-whitelist update: ' + (await refreshed.innerText()).replaceAll('\n', ' | '))
    await screenshot('06-non-whitelist-update-done', 'Hub after the non-whitelisted generic update click')
  },
}
