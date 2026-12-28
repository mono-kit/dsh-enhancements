/** Real DSH smoke scenario for an intentionally line-tag-less fixture registry. */
import assert from 'node:assert/strict'
import {
  SIDECHAT_PACKAGE,
  startFixtureRegistry,
} from './fixture-registry.mjs'

export default {
  id: 'enhancements-hub-no-line-release',
  feature: 'enhancements-hub',
  scope: 'supported',
  timeoutMs: 60000,
  async run({ page, screenshot, note, dshHome, target }) {
    const registry = await startFixtureRegistry({
      dshHome,
      dshVersion: target.dshVersion,
      publishSidechatLineTag: false,
    })
    try {
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
      // Prove the updater actually inspected this registry instead of passing
      // because the overlay had not loaded yet.
      const deadline = Date.now() + 20000
      while (Date.now() < deadline && !registry.requests.includes(`/${SIDECHAT_PACKAGE}`)) {
        await page.waitForTimeout(100)
      }
      assert.ok(registry.requests.includes(`/${SIDECHAT_PACKAGE}`), 'Hub did not inspect the tag-less fixture registry')
      await page.waitForTimeout(1500)
      const hub = page.getByRole('region', { name: 'DSH Enhancements Updater' }).first()
      assert.equal(await hub.count(), 0)
      await screenshot('01-enhancements-hub-no-line-release', 'Hub hidden for a DSH line with no tagged sidechat release')
      note(`Fixture registry has no dsh-${registry.line} release for ${SIDECHAT_PACKAGE}; hub stayed hidden after inspecting it`)
    } finally {
      await registry.close()
    }
  },
}
